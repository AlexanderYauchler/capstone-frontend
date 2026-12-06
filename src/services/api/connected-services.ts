import { env } from '../../config/env';
import type { DashboardSummaryMetrics, ICoSignServices } from '../contracts';
import { getConnectedReviewBundle, toReleasedReport } from './connected-review';
import { apiRequest } from './http';
import { toClinicalSession, type ApiSession, type ApiSessionStatus } from './session-mapper';
import type {AnalyticsSummaryResponse, PipelineStageKey, PipelineStageState, ProcessingLifecycleState, ProcessingStatus,
  RecordingMetadata, StageStatus, User, WorkspacePreferences} from '../../domain/models';

// ============================================================================
// CoSign — Connected Mode API Adapter
// Activated when VITE_APP_MODE=connected.
// Note: Does NOT instantiate DemoStore or write any data to sessionStorage.
// ============================================================================

const EXT_BY_MIME: Record<string, string> = {
  'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/flac': '.flac',
};

// Frontend status filter -> backend statuses it covers
const STATUS_FILTER_TO_API: Record<string, readonly ApiSessionStatus[]> = {
  processing: ['transcribed'],
  needs_review: ['summarized'],
  processing_interrupted: ['failed'],
  clarification_needed: ['summarized'],
  released: ['released'],
};

interface ApiRecording {
  readonly id: number;
  readonly sessionId: number;
  readonly origin: 'live_microphone' | 'uploaded_file';
  readonly fileName: string | null;
  readonly mimeType: string;
  readonly durationSeconds: string | number;
  readonly sizeBytes: number;
  readonly createdAt: string;
}

const toRecording = (r: ApiRecording): RecordingMetadata => {
  const secs = Math.round(Number(r.durationSeconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    id: String(r.id),
    sessionId: String(r.sessionId),
    origin: r.origin,
    fileName: r.fileName ?? undefined,
    mimeType: r.mimeType,
    durationSeconds: secs,
    durationLabel: `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`,
    fileSizeBytes: r.sizeBytes,
    validationStatus: 'valid',
    recordedAt: r.createdAt,
  };
};

interface ApiProcessingStatus {
  readonly status: string;
  readonly failedStage: PipelineStageKey | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly retryCount: number;
  readonly maxRetries: number;
  readonly stages: ReadonlyArray<{ key: PipelineStageKey; status: StageStatus }>;
}

const STAGE_LABELS: Record<PipelineStageKey, string> = {
  audio_validation: 'Check audio',
  speech_transcription: 'Transcribe conversation',
  speaker_attribution: 'Identify speakers',
  structured_report: 'Draft SOAP report',
  clinician_review: 'Ready for your review',
};

const STAGE_DETAIL: Record<StageStatus, string> = {
  complete: 'Done',
  in_progress: 'Working on this step…',
  failed: 'This step did not finish',
  waiting: 'Waiting for the previous step',
};

const toProcessingState = (p: ApiProcessingStatus): ProcessingLifecycleState => {
  const running = Boolean(p.startedAt) && !p.completedAt && !p.failedStage;
  const status: ProcessingStatus =
    p.failedStage || p.status === 'failed' ? 'failed_retryable'
      : running ? 'running'
        : p.completedAt ? 'completed' : 'idle';
  return {
    status,
    kind: 'initial_processing',
    stages: p.stages.map((st): PipelineStageState => ({
      key: st.key, label: STAGE_LABELS[st.key], status: st.status, detailMessage: STAGE_DETAIL[st.status],
    })),
    failedStage: p.failedStage ?? undefined,
    retryCount: p.retryCount,
    maxRetries: p.maxRetries,
    startedAt: p.startedAt ?? undefined,
    completedAt: p.completedAt ?? undefined,
  };
};

// No sign-in yet: the API treats every request as this user (DEV_USER_ID = 4 in deps.py).
const DEV_CLINICIAN: User = {
  id: '4',
  displayName: 'Dr. Jordan Lee',
  email: 'jordan.lee@northfield-demo.org',
  role: 'clinician',
  title: 'Attending Physician · Primary Care',
  department: 'primary_care',
  organizationName: 'CoSign',
};

export function createConnectedServices(apiBaseUrl: string): ICoSignServices {
  const notConnectedError = (endpoint: string): Promise<never> =>
    Promise.reject(
      new Error(
        `Connected Mode endpoint (${apiBaseUrl}${endpoint}) is provisional and awaiting teammate backend service integration.`,
      ),
    );

  const sessionPath = (id: string) => `/sessions/${encodeURIComponent(id)}`;

  const getSession = async (id: string) =>
      toClinicalSession(await apiRequest<ApiSession>(apiBaseUrl, sessionPath(id)));

  const confirmConsent = async (id: string) =>
      toClinicalSession(
          await apiRequest<ApiSession>(apiBaseUrl, `${sessionPath(id)}/consent`, { method: 'POST' }),
      );

  const uploadAudio = async (
      sessionId: string, blob: Blob, fileName: string,
      signal?: AbortSignal, onProgress?: (pct: number) => void,
  ) => {
    const form = new FormData();
    form.append('file', blob, fileName);
    onProgress?.(30);

    const rec = await apiRequest<ApiRecording>(apiBaseUrl, `${sessionPath(sessionId)}/recordings`, {
      method: 'POST', body: form, signal,
    });

    onProgress?.(100);

    return { session: await getSession(sessionId), recording: toRecording(rec) };
  };

  return {
    mode: 'connected',
    auth: {
      getCurrentUser: async () => DEV_CLINICIAN,
      listDemoUsers: async () => [],
      switchRole: async () => DEV_CLINICIAN,   // roles can't change until sign-in exists
      signOut: async () => {},
    },
    sessions: {
      getDashboardMetrics: () => apiRequest<DashboardSummaryMetrics>(apiBaseUrl, '/sessions/dashboard-metrics'),

      listSessions: async (filter) => {
        const params = new URLSearchParams();
        const wanted =
            filter?.statusFilter && filter.statusFilter !== 'all'
                ? (STATUS_FILTER_TO_API[filter.statusFilter] ?? [])
                : null;
        if (wanted && wanted.length === 0) return []; // a filter the backend can't match yet
        wanted?.forEach((s) => params.append('status', s));
        if (filter?.encounterDate && filter.encounterDate !== 'all') {
          params.set('encounterDate', filter.encounterDate);
        }

        if (filter?.query?.trim()) params.set('q', filter.query.trim());

        const rows = await apiRequest<ApiSession[]>(apiBaseUrl, `/sessions?${params}`);
        return rows.map(toClinicalSession);
      },

      getSessionById: async (id) =>
          toClinicalSession(
              await apiRequest<ApiSession>(apiBaseUrl, `/sessions/${encodeURIComponent(id)}`),
          ),

      createSession: async (input) => {
        const created = await apiRequest<ApiSession>(apiBaseUrl, '/sessions', {
          method: 'POST',
          body: JSON.stringify({
            patientId: Number(input.patientId),
            department: input.department,
            visitType: input.visitType,
          }),
        });

        return input.consentConfirmed ? confirmConsent(String(created.id)) : toClinicalSession(created);
      },

      confirmPatientConsent: confirmConsent,
      getSessionReviewBundle: (id, signal) => getConnectedReviewBundle(apiBaseUrl, id, signal),

      listPatients: async () =>
        (await apiRequest<{ id: number; displayName: string; dateOfBirth: string }[]>(apiBaseUrl, '/patients'))
          .map((p) => ({
            id: String(p.id),
            displayName: p.displayName,
            dateOfBirthLabel: `DOB ${p.dateOfBirth}`,
            isSyntheticDemo: true as const,
          })),
    },
    capture: {
      getAudioFormatCapabilities: () => notConnectedError('/capture/capabilities'),
      saveLiveRecording: ({ sessionId, audioBlob, mimeType, signal, onProgress }) =>
          uploadAudio(sessionId, audioBlob,
              `live-recording${EXT_BY_MIME[mimeType.split(';')[0] ?? ''] ?? '.webm'}`, signal, onProgress),
      createSimulatedRecording: ({ sessionId }) =>
        notConnectedError(`/sessions/${sessionId}/recordings/simulated`),
      uploadConsentedAudioFile: ({ sessionId, audioBlob, fileName, signal, onProgress }) =>
          audioBlob
              ? uploadAudio(sessionId, audioBlob, fileName, signal, onProgress)
              : Promise.reject(new Error('No audio file was selected.')),
      discardRecording: (sessionId) =>
        notConnectedError(`/sessions/${sessionId}/recordings`),
    },
    processing: {
      // Returns at once with 202; the pipeline runs in the background on the API.
      startProcessingPipeline: async ({ sessionId }) => {
        await apiRequest<ApiProcessingStatus>(apiBaseUrl, `${sessionPath(sessionId)}/processing/start`, {
          method: 'POST',
          body: JSON.stringify({ model: env.VITE_OLLAMA_MODEL }),
        });
        return getSession(sessionId);
      },

      getProcessingStatus: async (sessionId) =>
        toProcessingState(
          await apiRequest<ApiProcessingStatus>(apiBaseUrl, `${sessionPath(sessionId)}/processing/status`),
        ),

      retryProcessingPipeline: async (sessionId) => {
        await apiRequest<ApiProcessingStatus>(apiBaseUrl, `${sessionPath(sessionId)}/processing/retry`, {
          method: 'POST',
          body: JSON.stringify({ model: env.VITE_OLLAMA_MODEL }),
        });
        return getSession(sessionId);
      },

      // Demo-only shortcut; the real pipeline finishes on its own.
      completeProcessingPipelineDemo: async (sessionId) => ({ session: await getSession(sessionId) }),
    },
    review: {
      saveDraft: async ({ sessionId, expectedRevision }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/report/save`, {
          method: 'POST',
          body: JSON.stringify({ expectedRevision }),
        });
        return getSession(sessionId);
      },

      resolveClarifications: async ({ sessionId, expectedRevision, answers }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/clarifications`, {
          method: 'POST',
          body: JSON.stringify({
            expectedRevision,
            answers: answers.map((a) => ({
              clarificationId: Number(a.questionId),
              responseText: a.responseText,
            })),
          }),
        });
        return getConnectedReviewBundle(apiBaseUrl, sessionId);
      },

      reopenClarification: async ({ sessionId, questionId }) => {
        await apiRequest(
          apiBaseUrl,
          `${sessionPath(sessionId)}/clarifications/${encodeURIComponent(questionId)}/reopen`,
          { method: 'POST' },
        );
        return getConnectedReviewBundle(apiBaseUrl, sessionId);
      },

      editReport: async ({ sessionId, expectedRevision, soapUpdates, changeSummary, ...sections }) => {
        const soap = { ...sections, ...soapUpdates };
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/report`, {
          method: 'POST',
          body: JSON.stringify({
            expectedRevision,
            subjective: soap.subjective ?? '',
            objective: soap.objective ?? '',
            assessment: soap.assessment ?? '',
            plan: soap.plan ?? '',
            additionalNotes: soap.additionalNotes,
            changeSummary,
          }),
        });
        return getConnectedReviewBundle(apiBaseUrl, sessionId);
      },

      rejectAndRegenerate: async ({ sessionId, expectedRevision, rejectionReason }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/report/reject`, {
          method: 'POST',
          body: JSON.stringify({
            expectedRevision,
            rejectionReason,
            model: env.VITE_OLLAMA_MODEL,
          }),
        });
        return getConnectedReviewBundle(apiBaseUrl, sessionId);
      },

      completeRegeneration: (sessionId) => getConnectedReviewBundle(apiBaseUrl, sessionId),
      approveAndFinalize: async ({ sessionId, expectedRevision }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/report/approve`, {
          method: 'POST',
          body: JSON.stringify({ expectedRevision }),
        });
        return getConnectedReviewBundle(apiBaseUrl, sessionId);
      },
      releaseToPatient: async ({ sessionId, expectedRevision }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/release`, {
          method: 'POST',
          body: JSON.stringify({ expectedRevision }),
        });
        return getConnectedReviewBundle(apiBaseUrl, sessionId);
      },
    },
    privacy: {
      completePrivacyVerification: async (id) =>
        toClinicalSession(await apiRequest<ApiSession>(apiBaseUrl, `${sessionPath(id)}/privacy/verify`, { method: 'POST' })),
      triggerVerificationRetryDemo: async (id) =>
        toClinicalSession(await apiRequest<ApiSession>(apiBaseUrl, `${sessionPath(id)}/privacy/retry`, { method: 'POST' })),
    },
    patientPortal: {
      // the API knows the patient from the signed-in user, so the patientId argument is not sent
      listReleasedReportsForPatient: async () => {
        const rows = await apiRequest<{ session: ApiSession; report: unknown }[]>(apiBaseUrl, '/patient/reports');
        return rows.map(toReleasedReport);
      },
      getReleasedReportDetail: async (_, id) =>
        toReleasedReport(await apiRequest<{ session: ApiSession; report: unknown }>(apiBaseUrl, `/patient/reports/${id}`)),
    },
    analytics: {
      getAggregateSummary: (criteria) => {
        const query = new URLSearchParams(
          Object.entries(criteria).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]),
        ).toString();
        return apiRequest<AnalyticsSummaryResponse>(apiBaseUrl, `/analytics/aggregate${query ? `?${query}` : ''}`);
      },
    },
    admin: {
      listAuditEvents: () => notConnectedError('/audit-events'),
      getPreferences: () => apiRequest<WorkspacePreferences>(apiBaseUrl, "/preferences"),
      savePreferences: (preferences) =>
      apiRequest<WorkspacePreferences>(apiBaseUrl, "/preferences", {
        method: "PATCH",
        body: JSON.stringify(preferences),
      }),
    },
  };
}
