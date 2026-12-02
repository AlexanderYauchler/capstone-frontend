import { z } from 'zod';
import type {
  ClinicalReport,
  ClinicalSession,
  Transcript,
} from '../../domain/models';
import type { SessionReviewBundle } from '../contracts';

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
});

async function readJson<Schema extends z.ZodType>(
  url: string,
  schema: Schema,
  label: string,
  signal?: AbortSignal,
  missingDetail?: string,
): Promise<z.output<Schema> | undefined> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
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

function mapReport(
  session: ClinicalSession,
  data: z.infer<typeof summarySchema>,
  transcript?: Transcript,
): ClinicalReport {
  const segments = new Map(
    transcript?.segments.map((segment) => [segment.id, segment]),
  );
  const findings = Array.isArray(data.provenanceFindings)
    ? data.provenanceFindings
    : [];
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
    soap: {
      subjective: data.subjective ?? '',
      objective: data.objective ?? '',
      assessment: data.assessment ?? '',
      plan: data.plan ?? '',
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
        },
      ];
    }),
    clarifications: [],
    revisions: [],
    patientNextSteps: {
      medicationSummary: '',
      testsOrdered: '',
      followUpInstructions: '',
      contactGuidance: '',
    },
    isSimulatedAiOutput: false,
  };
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

  const [latestTranscript, latestSummary] = await Promise.all([
    readJson(
      `${url}/transcripts/latest`,
      transcriptSchema,
      'transcript',
      signal,
      'No transcript yet',
    ),
    readJson(
      `${url}/summaries/latest`,
      summarySchema,
      'SOAP draft',
      signal,
      'No summary for this visit yet',
    ),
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
      origin: 'unselected',
      consentConfirmed: Boolean(visit.consentConfirmedAt),
      consentConfirmedAt: visit.consentConfirmedAt ?? undefined,
      consentConfirmedByUserId:
        visit.consentConfirmedBy == null
          ? undefined
          : String(visit.consentConfirmedBy),
      selectedDeviceLabel: '',
      durationSeconds: 0,
    },
    processing: {
      status:
        visit.status === 'failed'
          ? 'failed_retryable'
          : draftReady
            ? 'completed'
            : 'idle',
      startedAt: visit.processingStartedAt ?? undefined,
      stages: [],
      retryCount: 0,
      maxRetries: 0,
    },
    review: {
      status: draftReady ? 'draft_ready_for_approval' : 'not_generated',
      currentReportId: summary && String(summary.id),
      currentRevision: summary?.revisionNumber ?? 0,
      unresolvedClarificationCount: 0,
      isDraftSaved: false,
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
    report: summary && mapReport(session, summary, transcript),
    reviewNotice: mismatchedSummary
      ? 'The latest SOAP draft belongs to an earlier transcript. Refresh after the draft for this transcript is available.'
      : (summary?.neededClarification ?? undefined),
  };
}
