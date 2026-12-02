import { env } from '../../config/env';
import type { ICoSignServices } from '../contracts';
import { apiRequest } from './http';
import { toClinicalSession, type ApiSession, type ApiSessionStatus } from './session-mapper';
import type {ClinicalReport, ClinicalSession, PipelineStageKey, PipelineStageState,
  ProcessingLifecycleState, ProcessingStatus, ProvenanceFinding, RecordingMetadata, SoapSectionKey,
  StageStatus, Transcript, TranscriptSegment, User, WorkspacePreferences} from '../../domain/models';

// ============================================================================
// CoSign — Connected Mode Provisional API Adapter Skeleton
// Activated when VITE_APP_MODE=connected.
// Note: Does NOT instantiate DemoStore or write any data to sessionStorage.
// ============================================================================

const EXT_BY_MIME: Record<string, string> = {
  'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/flac': '.flac',
};

// Frontend status filter -> backend statuses it covers
const STATUS_FILTER_TO_API: Record<string, readonly ApiSessionStatus[]> = {
  processing: ['transcribed', 'redacted'],
  needs_review: ['summarized'],
  processing_interrupted: ['failed'],
  clarification_needed: [],
  released: [],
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

interface ApiTranscriptSegment {
  readonly id: number;
  readonly transcriptId: number;
  readonly speakerLabel: string;
  readonly text: string;
  readonly startTime: string | number;
  readonly endTime: string | number;
}

interface ApiTranscript {
  readonly id: number;
  readonly sessionId: number;
  readonly rawText: string;
  readonly createdAt: string;
  readonly segments: readonly ApiTranscriptSegment[];
}

interface ApiProvenanceFinding {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly soapSection: SoapSectionKey | null;
  readonly sourceSegmentId: string | null;
  readonly sourceTimestamp: string | null;
  readonly requiresClarification: boolean;
}

interface ApiSummary {
  readonly id: number;
  readonly transcriptId: number;
  readonly revisionNumber: number;
  readonly origin: ClinicalReport['revisions'][number]['origin'];
  readonly subjective: string | null;
  readonly objective: string | null;
  readonly assessment: string | null;
  readonly plan: string | null;
  readonly neededClarification: string | null;
  readonly followUpDocumented: boolean;
  readonly modelUsed: string;
  readonly provenanceFindings: readonly ApiProvenanceFinding[] | null;
  readonly createdAt: string;
}

const clockLabel = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const toTranscript = (t: ApiTranscript): Transcript => ({
  id: String(t.id),
  sessionId: String(t.sessionId),
  generatedAt: t.createdAt,
  segments: (t.segments ?? []).map((seg): TranscriptSegment => {
    const start = Number(seg.startTime);
    return {
      id: String(seg.id),
      sessionId: String(t.sessionId),
      startSeconds: start,
      endSeconds: Number(seg.endTime),
      timestampLabel: clockLabel(start),
      // The API keeps the label Whisper produced; anything not clearly the patient reads as the clinician.
      speaker: (seg.speakerLabel ?? '').toLowerCase().includes('patient') ? 'patient' : 'clinician',
      text: seg.text,
      evidenceTitle: `Turn at ${clockLabel(start)}`,
      evidenceDetail: seg.text,
    };
  }),
});

const toReport = (su: ApiSummary, session: ClinicalSession): ClinicalReport => {
  const soap = {
    subjective: su.subjective ?? '',
    objective: su.objective ?? '',
    assessment: su.assessment ?? '',
    plan: su.plan ?? '',
  };
  return {
    id: String(su.id),
    sessionId: session.id,
    patientId: session.patientId,
    patientName: session.patientName,
    clinicianName: session.assignedClinicianName,
    visitType: session.visitType,
    encounterDate: session.encounterDate,
    templateId: session.templateId,
    currentRevision: su.revisionNumber,
    soap,
    provenanceFindings: (su.provenanceFindings ?? []).map((pf): ProvenanceFinding => ({
      id: pf.id,
      label: pf.label,
      summary: pf.summary,
      soapSection: pf.soapSection ?? undefined,
      sourceSegmentId: pf.sourceSegmentId ?? undefined,
      sourceTimestamp: pf.sourceTimestamp ?? undefined,
      requiresClarification: pf.requiresClarification,
    })),
    // Not produced by the API yet.
    patientNextSteps: { medicationSummary: '', testsOrdered: '', followUpInstructions: '', contactGuidance: '' },
    clarifications: [],
    revisions: [{
      revisionNumber: su.revisionNumber,
      createdAt: su.createdAt,
      origin: su.origin,
      authorId: 'ai',
      authorDisplayName: su.modelUsed,
      soap,
      unresolvedClarificationCount: 0,
      changeSummary: `Drafted by ${su.modelUsed}`,
    }],
    isSimulatedAiOutput: false,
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

  const reviewBundle = async (id: string) => {
    const session = await getSession(id);
    // A visit that has not reached these stages yet returns 404; that is not an error here.
    const [transcript, summary] = await Promise.all([
      apiRequest<ApiTranscript>(apiBaseUrl, `${sessionPath(id)}/transcripts/latest`).catch(() => null),
      apiRequest<ApiSummary>(apiBaseUrl, `${sessionPath(id)}/summaries/latest`).catch(() => null),
    ]);
    // A mapping slip must not hide the visit itself, which the capture screen needs.
    const safely = <T,>(what: string, map: () => T): T | undefined => {
      try {
        return map();
      } catch (err) {
        console.error(`Could not read the ${what} for visit ${id}`, err);
        return undefined;
      }
    };
    return {
      session,
      transcript: transcript ? safely('transcript', () => toTranscript(transcript)) : undefined,
      report: summary ? safely('report', () => toReport(summary, session)) : undefined,
    };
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
      getDashboardMetrics: () => notConnectedError('/sessions/dashboard-metrics'),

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
      getSessionReviewBundle: reviewBundle,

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
      saveDraft: ({ sessionId }) => notConnectedError(`/sessions/${sessionId}/report/save`),
      resolveClarifications: ({ sessionId }) =>
        notConnectedError(`/sessions/${sessionId}/clarifications`),
      reopenClarification: ({ sessionId, questionId }) =>
        notConnectedError(`/sessions/${sessionId}/clarifications/${questionId}/reopen`),
      editReport: ({ sessionId }) => notConnectedError(`/sessions/${sessionId}/report`),
      rejectAndRegenerate: ({ sessionId }) =>
        notConnectedError(`/sessions/${sessionId}/report/reject`),
      completeRegeneration: (sessionId) =>
        notConnectedError(`/sessions/${sessionId}/report/complete-regeneration`),
      approveAndFinalize: async ({ sessionId, expectedRevision }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/report/approve`, {
          method: 'POST',
          body: JSON.stringify({ expectedRevision }),
        });
        return reviewBundle(sessionId);
      },
      releaseToPatient: async ({ sessionId, expectedRevision }) => {
        await apiRequest(apiBaseUrl, `${sessionPath(sessionId)}/release`, {
          method: 'POST',
          body: JSON.stringify({ expectedRevision }),
        });
        return reviewBundle(sessionId);
      },
    },
    privacy: {
      completePrivacyVerification: (id) => notConnectedError(`/sessions/${id}/privacy/verify`),
      triggerVerificationRetryDemo: (id) => notConnectedError(`/sessions/${id}/privacy/retry`),
    },
    patientPortal: {
      listReleasedReportsForPatient: () => notConnectedError('/patient/reports'),
      getReleasedReportDetail: (_, id) => notConnectedError(`/patient/reports/${id}`),
    },
    analytics: {
      getAggregateSummary: () => notConnectedError('/analytics/aggregate'),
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
