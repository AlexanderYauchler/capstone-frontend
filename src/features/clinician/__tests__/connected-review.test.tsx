import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers/AppProviders';
import { appRoutes } from '../../../app/router/routes';

vi.mock('../../../config/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../config/env')>();
  return {
    ...actual,
    env: {
      ...actual.env,
      VITE_APP_MODE: 'connected',
      VITE_API_BASE_URL: '/api/v1/',
    },
  };
});

const sessionPath = '/api/v1/sessions/42';
const transcriptPath = `${sessionPath}/transcripts/latest`;
const summaryPath = `${sessionPath}/summaries/latest`;
const createdAt = '2026-11-30T17:39:08-05:00';
const visit = {
  id: 42,
  sessionDate: '2026-11-30',
  createdAt,
  status: 'summarized',
  patientId: 8,
  patientName: 'Synthetic Backend Patient',
  clinicianId: 4,
  clinicianName: 'Synthetic Backend Clinician',
  department: 'primary_care',
  visitType: 'Synthetic respiratory visit',
  consentConfirmedAt: createdAt,
};
const transcript = {
  id: 7,
  sessionId: 42,
  createdAt,
  segments: [
    {
      id: 53,
      transcriptId: 7,
      speakerLabel: 'UNKNOWN',
      text: 'The cough began three days ago.',
      startTime: '0.000',
      endTime: '2.540',
    },
    {
      id: 54,
      transcriptId: 7,
      speakerLabel: 'Speaker 2',
      text: 'Return in a week.',
      startTime: '2.540',
      endTime: '4.625',
    },
  ],
};
const summary = {
  id: 16,
  transcriptId: 7,
  revisionNumber: 2,
  subjective: 'Cough for three days.',
  objective: 'Clear lungs.',
  assessment: 'Viral cough.',
  plan: 'Follow up next week.',
  followUpDocumented: true,
  provenanceFindings: [
    {
      id: 'f1',
      label: 'Cough history',
      summary: 'Cough for three days.',
      soapSection: 'subjective',
      sourceSegmentId: '53',
      sourceTimestamp: null,
      requiresClarification: false,
    },
  ],
};

function mockReview(
  overrides: Partial<Record<string, () => Response | Promise<Response>>> = {},
) {
  const responses: Record<string, () => Response | Promise<Response>> = {
    [sessionPath]: () => Response.json(visit),
    [transcriptPath]: () => Response.json(transcript),
    [summaryPath]: () => Response.json(summary),
    ...overrides,
  };
  const fetchMock = vi.fn(
    async (url: string) =>
      responses[url]?.() ??
      Response.json({ detail: 'Not Found' }, { status: 404 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderReview({ desktop = false } = {}) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: desktop && query === '(min-width: 1024px)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  const router = createMemoryRouter(appRoutes, {
    initialEntries: ['/clinician/sessions/42'],
  });
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('Connected clinician review', () => {
  it('loads the backend visit, SOAP revision and timed transcript together on desktop', async () => {
    const fetchMock = mockReview();
    renderReview({ desktop: true });

    const soap = await screen.findByRole('region', {
      name: 'Report and clarifications panel',
    });
    expect(
      within(soap).getByRole('heading', { name: /SOAP Note.*Revision v2/ }),
    ).toBeVisible();
    for (const text of [
      summary.subjective,
      summary.objective,
      summary.assessment,
      summary.plan,
    ]) {
      expect(within(soap).getByText(text)).toBeVisible();
    }
    const evidence = screen.getByRole('region', {
      name: 'Transcript evidence panel',
    });
    const unknown = within(evidence).getByText('UNKNOWN').closest('li')!;
    expect(within(unknown).getByRole('blockquote')).toHaveTextContent(
      transcript.segments[0]!.text,
    );
    expect(
      within(unknown).getByRole('button', {
        name: 'Select evidence at 00:00.000–00:02.540',
      }),
    ).toBeVisible();
    expect(within(unknown).queryByText(/clinician|patient/i)).toBeNull();
    expect(within(evidence).getByText('Speaker 2')).toBeVisible();
    expect(
      within(evidence).getByRole('button', {
        name: 'Select evidence at 00:02.540–00:04.625',
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole('tablist', {
        name: 'Clinical review workbench panels',
      }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: /save draft|approve & finalize/i }),
    ).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      sessionPath,
      transcriptPath,
      summaryPath,
    ]);
  });

  it('supports keyboard navigation between the two review panels on smaller screens', async () => {
    mockReview();
    const user = userEvent.setup();
    renderReview();

    const reportTab = await screen.findByRole('tab', {
      name: /Report & Clarifications/,
    });
    const transcriptTab = screen.getByRole('tab', { name: 'Transcript (2)' });
    reportTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(transcriptTab).toHaveFocus();
    expect(reportTab).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');
    expect(transcriptTab).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel', { name: 'Transcript (2)' });
    expect(within(panel).getByText('UNKNOWN')).toBeVisible();
    expect(screen.queryByRole('heading', { name: /SOAP Note/ })).toBeNull();
    await user.keyboard('{Home}');
    expect(reportTab).toHaveFocus();
    expect(transcriptTab).toHaveAttribute('aria-selected', 'true');
    await user.keyboard(' ');
    expect(screen.getByRole('heading', { name: /SOAP Note/ })).toBeVisible();
  });

  it('shows an accessible loading state and supports refreshing when outputs are missing', async () => {
    let finishVisit!: (response: Response) => void;
    const pendingVisit = new Promise<Response>((resolve) => {
      finishVisit = resolve;
    });
    const visitResponse = vi
      .fn()
      .mockImplementationOnce(() => pendingVisit)
      .mockImplementation(() => Response.json({ ...visit, status: 'pending' }));
    const fetchMock = mockReview({
      [sessionPath]: visitResponse,
      [transcriptPath]: () =>
        Response.json({ detail: 'No transcript yet' }, { status: 404 }),
      [summaryPath]: () =>
        Response.json(
          { detail: 'No summary for this visit yet' },
          { status: 404 },
        ),
    });
    const user = userEvent.setup();
    renderReview({ desktop: true });

    expect(
      await screen.findByText('Loading clinical session 42…'),
    ).toBeVisible();
    finishVisit(Response.json({ ...visit, status: 'pending' }));
    expect(
      await screen.findByRole('heading', { name: 'SOAP draft unavailable' }),
    ).toBeVisible();
    expect(
      screen.getByText('There is no transcript available for this visit yet.'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Refresh review' }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([url]) => url === summaryPath),
      ).toHaveLength(2),
    );
  });

  it('reports failed requests and lets a clinician retry', async () => {
    const summaryResponse = vi
      .fn()
      .mockImplementationOnce(() => Response.json({}, { status: 503 }))
      .mockImplementation(() => Response.json(summary));
    mockReview({ [summaryPath]: summaryResponse });
    const user = userEvent.setup();
    renderReview({ desktop: true });

    expect(
      await screen.findByText('Could not load the SOAP draft (HTTP 503).'),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Retry Loading Session' }),
    );
    expect(
      await screen.findByRole('heading', { name: /SOAP Note.*Revision v2/ }),
    ).toBeVisible();
  });

  it('does not pair a SOAP revision with a different transcript', async () => {
    mockReview({
      [summaryPath]: () => Response.json({ ...summary, transcriptId: 6 }),
    });
    renderReview({ desktop: true });

    expect(
      await screen.findByText(
        /latest SOAP draft belongs to an earlier transcript/,
      ),
    ).toBeVisible();
    expect(screen.getByText('UNKNOWN')).toBeVisible();
    expect(screen.queryByRole('heading', { name: /SOAP Note/ })).toBeNull();
  });
});
