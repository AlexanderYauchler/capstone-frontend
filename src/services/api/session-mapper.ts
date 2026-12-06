import type {
    ClinicalSession,
    DepartmentId,
    DiagnosisCategory,
    PipelineStageKey,
    PrivacyStatus,
} from '../../domain/models';

export type ApiSessionStatus =
    | 'pending'
    | 'recorded'
    | 'transcribed'
    | 'summarized'
    | 'redacted'      // still in the enum, unused
    | 'verified'
    | 'released'
    | 'failed';

export interface ApiSession {
    readonly id: number;
    readonly sessionDate: string;
    readonly status: ApiSessionStatus;
    readonly createdAt: string;
    readonly patientId: number | null;
    readonly patientName: string | null;
    readonly clinicianId: number | null;
    readonly clinicianName: string | null;
    readonly department: string | null;
    readonly visitType: string | null;
    // added by migrations 003–007a
    readonly consentConfirmedAt: string | null;
    readonly consentConfirmedBy: number | null;
    readonly processingStartedAt: string | null;
    readonly failedStage: PipelineStageKey | null;
    readonly releasedAt: string | null;
    readonly releasedBy: number | null;
    readonly releasedByName?: string | null;
    readonly approvedRevision?: number | null;
    readonly diagnosisCategory: DiagnosisCategory;
    readonly primarySymptom: ClinicalSession['primarySymptom'];
    readonly privacyVerifiedAt: string | null;
    readonly privacyStatus?: PrivacyStatus;
    readonly privacyPassesCompleted?: number;
    readonly privacyRetryReason?: string | null;
    readonly unresolvedClarifications?: number;
}

const DEPARTMENTS: readonly DepartmentId[] = ['primary_care', 'endocrinology', 'cardiology', 'acute_care'];

// The database stores department as free text; the frontend only accepts these four values.
const toDepartment = (d: string | null): DepartmentId =>
    DEPARTMENTS.includes(d as DepartmentId) ? (d as DepartmentId) : 'primary_care';

const idOrUndefined = (n: number | null) => (n != null ? String(n) : undefined);

const latest = (...ts: (string | null)[]) =>
    ts.filter((t): t is string => t != null).sort().at(-1)!;

export function toClinicalSession(s: ApiSession): ClinicalSession {
    const st = s.status;
    const hasAudio = st !== 'pending';
    const draftReady = st === 'summarized' || st === 'verified' || st === 'released';
    const approved = st === 'verified' || st === 'released';
    const openQuestions = s.unresolvedClarifications ?? 0;

    return {
        id: String(s.id),
        patientId: s.patientId != null ? String(s.patientId) : 'unassigned',
        patientName: s.patientName ?? `Visit #${s.id}`,
        assignedClinicianId: s.clinicianId != null ? String(s.clinicianId) : 'unassigned',
        assignedClinicianName: s.clinicianName ?? 'Unassigned',
        department: toDepartment(s.department),
        visitType: s.visitType ?? 'Clinic visit',

        diagnosisCategory: s.diagnosisCategory,
        primarySymptom: s.primarySymptom,
        followUpDocumented: false,          // comes from the summary
        templateId: 'soap_standard',

        encounterDate: s.sessionDate,
        createdAt: s.createdAt,
        updatedAt: latest(s.createdAt, s.consentConfirmedAt, s.processingStartedAt, s.releasedAt, s.privacyVerifiedAt),

        capture: {
            status: hasAudio
                ? 'capture_completed'
                : s.consentConfirmedAt ? 'ready_to_capture' : 'consent_pending',
            origin: hasAudio ? 'uploaded_file' : 'unselected',   // real value comes from /recordings
            consentConfirmed: s.consentConfirmedAt != null,
            consentConfirmedAt: s.consentConfirmedAt ?? undefined,
            consentConfirmedByUserId: idOrUndefined(s.consentConfirmedBy),
            selectedDeviceLabel: '',
            durationSeconds: 0,
        },

        processing: {
            status:
                st === 'failed' ? 'failed_retryable'
                    : draftReady ? 'completed'
                        : st === 'transcribed' || (st === 'recorded' && s.processingStartedAt) ? 'running'
                            : 'idle',
            kind: 'initial_processing',
            stages: [],
            failedStage: s.failedStage ?? undefined,
            retryCount: 0,
            maxRetries: 2,
            startedAt: s.processingStartedAt ?? undefined,
        },

        review: {
            status: approved
                ? 'approved_finalized'
                : st !== 'summarized' ? 'not_generated'
                    : openQuestions > 0 ? 'draft_requires_clarification' : 'draft_ready_for_approval',
            currentRevision: draftReady ? 1 : 0,   // real value comes from /summaries
            unresolvedClarificationCount: openQuestions,
            isDraftSaved: false,
        },

        release:
            st === 'released'
                ? {
                    status: 'released',
                    releasedAt: s.releasedAt ?? undefined,
                    releasedByUserId: idOrUndefined(s.releasedBy),
                    releasedByDisplayName: s.releasedByName ?? undefined,
                    releasedRevision: s.approvedRevision ?? undefined,
                }
                : { status: 'not_released' },

        privacy: {
            status: s.privacyStatus ?? (s.privacyVerifiedAt ? 'verified_eligible' : 'not_started'),
            safeHarborChecked: (s.privacyStatus ?? (s.privacyVerifiedAt ? 'verified_eligible' : '')) === 'verified_eligible',
            independentPassesCompleted: s.privacyPassesCompleted ?? (s.privacyVerifiedAt ? 2 : 0),
            lastProcessedAt: s.privacyVerifiedAt ?? undefined,
            retryReason: s.privacyRetryReason ?? undefined,
        },
    };
}