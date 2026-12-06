import { z } from 'zod';
import type {
  ClarificationQuestion,
  ClinicalReport,
  ClinicalSession,
  PipelineStageState,
  ReportRevision,
  Transcript,
} from '../../domain/models';
import type { SessionReviewBundle } from '../contracts';
import { devUserHeaders } from './dev-identity';
import { toClinicalSession, type ApiSession } from './session-mapper';

const id = z.number().int().positive();
const department = z.enum([
  'primary_care',
  'endocrinology',
  'cardiology',
  'acute_care',
]);
const diagnosis = z.enum([
  'diabetes',
  'hypertension',
  'URI_acute',
  'wellness',
  'other',
]);
const symptom = z.enum([
  'Fatigue',
  'Cough',
  'Headache',
  'Increased thirst',
  'Other',
]);

const sessionSchema = z.object({
  id,
  sessionDate: z.string(),
  createdAt: z.string(),
  status: z.enum([
    'pending',
    'recorded',
    'transcribed',
    'summarized',
    'redacted',
    'verified',
    'released',
    'failed',
  ]),
  patientId: id.nullable(),
  patientName: z.string().nullable(),
  clinicianId: id.nullable(),
  clinicianName: z.string().nullable(),
  department: z.string().nullable(),
  visitType: z.string().nullable(),
  lastSavedRevision: z.number().int().nullish(),
  processingRetryCount: z.number().int().default(0),
  consentConfirmedAt: z.string().nullish(),
  consentConfirmedBy: id.nullish(),
  processingStartedAt: z.string().nullish(),
  diagnosisCategory: z.string().nullish(),
  primarySymptom: z.string().nullish(),
  releasedAt: z.string().nullish(),
  releasedBy: id.nullish(),
});

const seconds = z
  .union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/)])
  .transform(Number)
  .pipe(z.number().finite().nonnegative());

const transcriptSchema = z.object({
  id,
  sessionId: id,
  createdAt: z.string(),
  segments: z.array(
    z.object({
      id,
      transcriptId: id,
      speakerLabel: z.string().min(1),
      text: z.string(),
      startTime: seconds,
      endTime: seconds,
    }),
  ),
});

const findingSchema = z.object({
  id: z.string(),
  label: z.string(),
  summary: z.string(),
  soapSection: z
    .enum(['subjective', 'objective', 'assessment', 'plan'])
    .nullish(),
  sourceSegmentId: z.union([id, z.string()]).nullish(),
  sourceTimestamp: z.string().nullish(),
  requiresClarification: z.boolean(),
  uncertainWords: z.array(z.string()).nullish(),
});

// A visit only has these once the pipeline has written them.
const TRANSCRIBED_STATUSES = new Set([
  'transcribed',
  'summarized',
  'redacted',
  'verified',
  'released',
  'failed',
]);
const DRAFTED_STATUSES = new Set([
  'summarized',
  'redacted',
  'verified',
  'released',
]);

const recordingSchema = z.object({
  id,
  origin: z.enum(['live_microphone', 'uploaded_file']),
  fileName: z.string().nullish(),
  durationSeconds: seconds,
  createdAt: z.string(),
});

const stageSchema = z.object({
  key: z.enum([
    'audio_validation',
    'speech_transcription',
    'speaker_attribution',
    'structured_report',
    'clinician_review',
  ]),
  status: z.enum(['waiting', 'in_progress', 'complete', 'failed']),
});

const processingSchema = z.object({
  status: z.string(),
  failedStage: stageSchema.shape.key.nullish(),
  startedAt: z.string().nullish(),
  completedAt: z.string().nullish(),
  retryCount: z.number().int(),
  maxRetries: z.number().int(),
  stages: z.array(stageSchema),
});

const nextStepsSchema = z.object({
  medicationSummary: z.string().nullish(),
  testsOrdered: z.string().nullish(),
  followUpInstructions: z.string().nullish(),
  contactGuidance: z.string().nullish(),
});

const clarificationSchema = z.object({
  id,
  summaryId: id,
  orderIndex: z.number().int(),
  prompt: z.string(),
  sourceSegmentId: id.nullish(),
  sourceQuote: z.string().nullish(),
  status: z.enum(['unresolved', 'resolved']),
  responseText: z.string().nullish(),
  respondedBy: id.nullish(),
  respondedAt: z.string().nullish(),
  clinicalRationale: z.string().nullish(),
});

const summarySchema = z.object({
  id,
  transcriptId: id,
  revisionNumber: z.number().int().positive(),
  subjective: z.string().nullable(),
  objective: z.string().nullable(),
  assessment: z.string().nullable(),
  plan: z.string().nullable(),
  neededClarification: z.string().nullish(),
  followUpDocumented: z.boolean(),
  provenanceFindings: z.unknown(),
  origin: z.string(),
  additionalNotes: z.string().nullish(),
  changeSummary: z.string().nullish(),
  rejectionReason: z.string().nullish(),
  createdBy: id.nullish(),
  patientNextSteps: z.unknown(),
  narrativeSummary: z.string().nullish(),
  createdAt: z.string(),
});

async function readJson<Schema extends z.ZodType>(
  url: string,
  schema: Schema,
  label: string,
  signal?: AbortSignal,
  missingDetail?: string,
): Promise<z.output<Schema> | undefined> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', ...devUserHeaders() },
    signal,
  });
  if (response.status === 404) {
    const body: unknown = await response.json().catch(() => null);
    if (
      missingDetail &&
      z.object({ detail: z.literal(missingDetail) }).safeParse(body).success
    ) {
      return undefined;
    }
    if (label === 'visit')
      throw new Error('This visit was not found on the backend.');
  }
  if (!response.ok)
    throw new Error(`Could not load the ${label} (HTTP ${response.status}).`);

  const data = schema.safeParse(await response.json().catch(() => null));
  if (!data.success)
    throw new Error(`The backend returned an invalid ${label} response.`);
  return data.data;
}

function formatSegmentTime(seconds: number): string {
  const millis = Math.round(seconds * 1000);
  const minutes = String(Math.floor(millis / 60000)).padStart(2, '0');
  const remainder = ((millis % 60000) / 1000).toFixed(3).padStart(6, '0');
  return `${minutes}:${remainder}`;
}

const STAGE_LABELS: Record<z.infer<typeof stageSchema>['key'], string> = {
  audio_validation: 'Check audio',
  speech_transcription: 'Transcribe conversation',
  speaker_attribution: 'Identify speakers',
  structured_report: 'Draft SOAP report',
  clinician_review: 'Ready for your review',
};

const STAGE_DETAIL: Record<z.infer<typeof stageSchema>['status'], string> = {
  complete: 'Done',
  in_progress: 'Working on this step…',
  failed: 'This step did not finish',
  waiting: 'Waiting for the previous step',
};

function mapTranscript(
  visitId: string,
  data: z.infer<typeof transcriptSchema>,
): Transcript {
  return {
    id: String(data.id),
    sessionId: visitId,
    generatedAt: data.createdAt,
    segments: data.segments.map((segment) => {
      const role = segment.speakerLabel.trim().toLowerCase();
      return {
        id: String(segment.id),
        sessionId: visitId,
        text: segment.text,
        speaker: role === 'patient' || role === 'clinician' ? role : 'unknown',
        speakerLabel: segment.speakerLabel,
        startSeconds: segment.startTime,
        endSeconds: segment.endTime,
        timestampLabel: `${formatSegmentTime(segment.startTime)}–${formatSegmentTime(segment.endTime)}`,
        evidenceTitle: 'Transcript segment',
        evidenceDetail: '',
      };
    }),
  };
}

function mapClarifications(
  visitId: string,
  revision: number,
  rows: z.infer<typeof clarificationSchema>[],
  transcript?: Transcript,
): ClarificationQuestion[] {
  const segments = new Map(
    transcript?.segments.map((segment) => [segment.id, segment]),
  );
  return rows.map((row) => {
    const segment = segments.get(String(row.sourceSegmentId));
    return {
      id: String(row.id),
      sessionId: visitId,
      reportRevision: revision,
      orderIndex: row.orderIndex,
      prompt: row.prompt,
      defaultDemoAnswer: '',
      sourceSegmentId: segment?.id ?? '',
      sourceTimestamp: segment?.timestampLabel ?? '',
      sourceQuote: row.sourceQuote ?? '',
      clinicalRationale: row.clinicalRationale ?? '',
      status: row.status,
      response:
        row.responseText && row.respondedAt
          ? {
              questionId: String(row.id),
              responseText: row.responseText,
              respondedByUserId: String(row.respondedBy ?? ''),
              respondedByDisplayName: '',
              respondedAt: row.respondedAt,
            }
          : undefined,
    };
  });
}

const REVISION_ORIGINS = [
  'ai_initial_draft',
  'clinician_clarification',
  'clinician_edit',
  'ai_regenerated_draft',
] as const;

function mapRevisions(
  rows: z.infer<typeof summarySchema>[],
  clinicianName: string,
): ReportRevision[] {
  return rows.map((row) => ({
    revisionNumber: row.revisionNumber,
    createdAt: row.createdAt,
    origin:
      (REVISION_ORIGINS as readonly string[]).includes(row.origin)
        ? (row.origin as ReportRevision['origin'])
        : 'ai_initial_draft',
    authorId: String(row.createdBy ?? 'ai'),
    authorDisplayName: row.createdBy == null ? 'CoSign drafter' : clinicianName,
    soap: {
      subjective: row.subjective ?? '',
      objective: row.objective ?? '',
      assessment: row.assessment ?? '',
      plan: row.plan ?? '',
      additionalNotes: row.additionalNotes ?? undefined,
    },
    unresolvedClarificationCount: 0,
    changeSummary: row.changeSummary ?? `Revision ${row.revisionNumber}`,
    rejectionReason: row.rejectionReason ?? undefined,
  }));
}

function mapReport(
  session: ClinicalSession,
  data: z.infer<typeof summarySchema>,
  transcript?: Transcript,
  clarifications: ClarificationQuestion[] = [],
  revisions: ReportRevision[] = [],
): ClinicalReport {
  const segments = new Map(
    transcript?.segments.map((segment) => [segment.id, segment]),
  );
  const findings = Array.isArray(data.provenanceFindings)
    ? data.provenanceFindings
    : [];
  const nextSteps = nextStepsSchema.safeParse(data.patientNextSteps).data;
  return {
    id: String(data.id),
    sessionId: session.id,
    patientId: session.patientId,
    patientName: session.patientName,
    clinicianName: session.assignedClinicianName,
    visitType: session.visitType,
    encounterDate: session.encounterDate,
    templateId: session.templateId,
    currentRevision: data.revisionNumber,
    narrativeSummary: data.narrativeSummary ?? undefined,
    soap: {
      subjective: data.subjective ?? '',
      objective: data.objective ?? '',
      assessment: data.assessment ?? '',
      plan: data.plan ?? '',
      additionalNotes: data.additionalNotes ?? undefined,
    },
    provenanceFindings: findings.flatMap((finding: unknown) => {
      const parsed = findingSchema.safeParse(finding);
      if (!parsed.success) return [];
      const source = parsed.data;
      const segment = segments.get(String(source.sourceSegmentId));
      return [
        {
          id: source.id,
          label: source.label,
          summary: source.summary,
          soapSection: source.soapSection ?? undefined,
          sourceSegmentId: segment?.id,
          sourceTimestamp: source.sourceTimestamp ?? segment?.timestampLabel,
          requiresClarification: source.requiresClarification,
          uncertainWords: source.uncertainWords ?? undefined,
        },
      ];
    }),
    clarifications,
    revisions,
    patientNextSteps: {
      medicationSummary: nextSteps?.medicationSummary ?? '',
      testsOrdered: nextSteps?.testsOrdered ?? '',
      followUpInstructions: nextSteps?.followUpInstructions ?? '',
      contactGuidance: nextSteps?.contactGuidance ?? '',
    },
    isSimulatedAiOutput: false,
  };
}

// A released report from /patient/reports: the visit plus the revision the clinician approved.
// The portal leaves provenance out, so a missing key becomes an empty list.
const releasedReportSchema = summarySchema.extend({ provenanceFindings: z.unknown().default([]) });

export function toReleasedReport(row: { session: ApiSession; report: unknown }) {
  const session = toClinicalSession(row.session);
  return { session, report: mapReport(session, releasedReportSchema.parse(row.report)) };
}

export async function getConnectedReviewBundle(
  apiBaseUrl: string,
  visitId: string,
  signal?: AbortSignal,
): Promise<SessionReviewBundle> {
  const url = `${apiBaseUrl.replace(/\/+$/, '')}/sessions/${encodeURIComponent(visitId)}`;
  const visit = await readJson(url, sessionSchema, 'visit', signal);
  if (!visit || String(visit.id) !== visitId)
    throw new Error('The backend returned a different visit.');

  // Asking for a transcript or draft the visit cannot have yet only produces 404s in the console.
  const hasTranscript = TRANSCRIBED_STATUSES.has(visit.status);
  const hasDraft = DRAFTED_STATUSES.has(visit.status);

  const [latestTranscript, latestSummary, clarificationRows, recordings, processing, revisionRows] =
    await Promise.all([
      hasTranscript
        ? readJson(
            `${url}/transcripts/latest`,
            transcriptSchema,
            'transcript',
            signal,
            'No transcript yet',
          )
        : undefined,
      hasDraft
        ? readJson(
            `${url}/summaries/latest`,
            summarySchema,
            'SOAP draft',
            signal,
            'No summary for this visit yet',
          )
        : undefined,
      hasDraft
        ? readJson(
            `${url}/clarifications`,
            z.array(clarificationSchema),
            'clarifications',
            signal,
          )
        : undefined,
      readJson(`${url}/recordings`, z.array(recordingSchema), 'recordings', signal),
      readJson(`${url}/processing/status`, processingSchema, 'processing status', signal),
      hasDraft
        ? readJson(`${url}/summaries`, z.array(summarySchema), 'revisions', signal)
        : undefined,
    ]);

  if (
    latestTranscript &&
    (latestTranscript.sessionId !== visit.id ||
      latestTranscript.segments.some(
        (segment) =>
          segment.transcriptId !== latestTranscript.id ||
          segment.endTime < segment.startTime,
      ))
  ) {
    throw new Error(
      'The backend returned transcript data that does not match the visit or has invalid timestamps.',
    );
  }

  const transcript =
    latestTranscript && mapTranscript(visitId, latestTranscript);
  const mismatchedSummary = Boolean(
    latestSummary &&
    latestTranscript &&
    latestSummary.transcriptId !== latestTranscript.id,
  );
  const summary = mismatchedSummary ? undefined : latestSummary;
  const draftReady = Boolean(summary);
  const questions = summary
    ? (clarificationRows ?? []).filter((row) => row.summaryId === summary.id)
    : [];
  const recording = (recordings ?? [])[0];
  const clinicianName = visit.clinicianName ?? 'Unassigned';

  const session: ClinicalSession = {
    id: visitId,
    patientId: String(visit.patientId ?? ''),
    patientName: visit.patientName ?? 'Patient unavailable',
    assignedClinicianId: String(visit.clinicianId ?? ''),
    assignedClinicianName: visit.clinicianName ?? 'Unassigned',
    department: department.safeParse(visit.department).data ?? 'primary_care',
    visitType: visit.visitType ?? 'Clinical visit',
    diagnosisCategory:
      diagnosis.safeParse(visit.diagnosisCategory).data ?? 'other',
    primarySymptom: symptom.safeParse(visit.primarySymptom).data ?? 'Other',
    followUpDocumented: summary?.followUpDocumented ?? false,
    templateId: 'soap_standard',
    encounterDate: visit.sessionDate,
    createdAt: visit.createdAt,
    updatedAt: visit.createdAt,
    capture: {
      status:
        visit.status === 'pending'
          ? visit.consentConfirmedAt
            ? 'ready_to_capture'
            : 'consent_pending'
          : 'capture_completed',
      origin: recording?.origin ?? 'unselected',
      consentConfirmed: Boolean(visit.consentConfirmedAt),
      consentConfirmedAt: visit.consentConfirmedAt ?? undefined,
      consentConfirmedByUserId:
        visit.consentConfirmedBy == null
          ? undefined
          : String(visit.consentConfirmedBy),
      selectedDeviceLabel: '',
      durationSeconds: recording?.durationSeconds ?? 0,
    },
    processing: {
      status:
        visit.status === 'failed'
          ? 'failed_retryable'
          : draftReady
            ? 'completed'
            : 'idle',
      startedAt: visit.processingStartedAt ?? undefined,
      completedAt: processing?.completedAt ?? undefined,
      failedStage: processing?.failedStage ?? undefined,
      stages: (processing?.stages ?? []).map(
        (stage): PipelineStageState => ({
          key: stage.key,
          label: STAGE_LABELS[stage.key],
          status: stage.status,
          detailMessage: STAGE_DETAIL[stage.status],
        }),
      ),
      retryCount: processing?.retryCount ?? visit.processingRetryCount,
      maxRetries: processing?.maxRetries ?? 2,
    },
    review: {
      status:
        visit.status === 'verified' || visit.status === 'released'
          ? 'approved_finalized'
          : draftReady
            ? 'draft_ready_for_approval'
            : 'not_generated',
      currentReportId: summary && String(summary.id),
      currentRevision: summary?.revisionNumber ?? 0,
      unresolvedClarificationCount: questions.filter(
        (row) => row.status === 'unresolved',
      ).length,
      isDraftSaved:
        visit.lastSavedRevision != null &&
        visit.lastSavedRevision === summary?.revisionNumber,
    },
    release: {
      status: visit.status === 'released' ? 'released' : 'not_released',
      releasedAt: visit.releasedAt ?? undefined,
      releasedByUserId:
        visit.releasedBy == null ? undefined : String(visit.releasedBy),
    },
    privacy: {
      status: 'not_started',
      safeHarborChecked: false,
      independentPassesCompleted: 0,
    },
  };

  return {
    session,
    transcript,
    report:
      summary &&
      mapReport(
        session,
        summary,
        transcript,
        mapClarifications(visitId, summary.revisionNumber, questions, transcript),
        mapRevisions(revisionRows ?? [summary], clinicianName),
      ),
    reviewNotice: mismatchedSummary
      ? 'The latest SOAP draft belongs to an earlier transcript. Refresh after the draft for this transcript is available.'
      : (summary?.neededClarification ?? undefined),
  };
}
