# CoSign frontend UX research and improvement backlog

**Author:** Sanjana Gondariya  
**Audit date:** November 15, 2026  
**Repository:** `AlexanderYauchler/capstone-frontend`  
**Audited baseline:** `origin/main` at `f3e3294` (November 13, 2026)

## Scope and evidence rules

This report audits the existing React and TypeScript frontend and compares it with public information from Epic MyChart, Abridge, Nabla, OpenMRS, and Parkview Health. It does not treat marketing claims as independently proven product performance. Product observations below come from public product pages, public help material, published documentation, or a public research article.

Authenticated Epic, Abridge, Nabla, and Parkview clinician screens were not accessed. MyChart and Parkview observations are patient/public-site benchmarks, not observations of their internal clinician tools. Recommendations are labeled separately from observed product behavior.

The repository was inspected without changing application code or checking out another branch. The current `origin/main` tree was exported to a temporary directory for validation. The working branch was not rebased, merged, or pushed.

## Executive summary

CoSign is not a placeholder frontend. The main branch already implements the complete synthetic clinician demonstration flow: dashboard, session directory, consented capture, recording/upload/simulated audio, processing, SOAP editing, transcript provenance, clarification, revision history, approval, patient release, privacy verification, patient portal, analytics, administration, and settings.

The strongest next step is therefore not a redesign or rebuild. It is a focused usability and quality sprint that:

1. restores a real desktop note-and-evidence split view;
2. improves keyboard semantics, touch targets, and chart responsiveness;
3. reduces dashboard and review-page friction without removing safety gates;
4. makes silently applied recording metadata visible;
5. adds missing export/print affordances already identified in the design inventory; and
6. adds end-to-end accessibility and responsive checks so recent navigation/deployment work cannot regress.

## Repository and architecture audit

### Current architecture

| Concern | Existing implementation |
|---|---|
| Runtime/UI | React 19, TypeScript 6, Vite 8 |
| Routing | React Router 7 with role guards, route error recovery, route-level lazy loading, and a base path for GitHub Pages |
| Server state | TanStack Query with centralized invalidation for workflow mutations |
| Styling | Tailwind CSS 4 plus shared design tokens in `src/design-system/tokens.css` |
| UI primitives | Shared buttons, cards, badges, page headers, dialogs, drawers, progress, timelines, and SVG charts; Radix dialog primitives |
| Domain safety | Typed models plus state-machine guards for ownership, revision checks, clarification blockers, approval, and release |
| Service boundary | Pages depend on `ICoSignServices`; demo and provisional connected adapters implement the same contract |
| Demo data | Deterministic synthetic fixtures; serializable state in `sessionStorage`; audio blobs only in memory |
| Tests | Vitest, Testing Library, jsdom, JSX accessibility linting |

The architecture is appropriately modular for a capstone. Pages do not import the demo store directly, clinical safety rules are not embedded only in UI components, and connected-mode replacement is isolated behind service contracts. These are strengths to preserve.

### Existing feature inventory

| Area | What already works on `main` | Important limitation |
|---|---|---|
| Clinician dashboard | Dynamic KPI cards, priority clarification, actionable breakdown, queue tabs, table actions, errors/loading | Dense and repeats the New recording action; greeting is always “Good morning” |
| Clinical sessions | Search, status/date filters, sorting, URL-backed state, responsive table, empty/error states | No pagination is needed for the current small demo, but should be revisited for a real API |
| Recording | Patient/visit setup, consent gate, microphone selection, pause/resume/stop, upload, playback, simulated audio, retry/error handling, leave guard | Real upload/transcription is not connected; several visit metadata fields are applied but hidden |
| Processing | Simulated multi-stage progress, retry limit, interruption recovery | No real pipeline; regenerated demo text is unchanged |
| SOAP review | Editable SOAP sections, provenance links, original AI comparison, revision history, unsaved-change guard | Desktop still uses mutually exclusive tabs instead of simultaneous note/evidence review |
| Clarifications | Per-question and bulk save, chart-verified helper text, transcript jump, reopen/edit, approval blocking | Evidence inspection moves the user away from the note because of the all-width tab layout |
| Approval/release | Readiness checklist, confirmation dialogs, revision locking, separate patient release, audit trail | Post-finalization addenda/amendments are deferred |
| Review queue | Groups reports by clinician next action | Completed reports remain expanded with all actionable groups, increasing page length |
| Patient portal | Released-only reports, overview/history, patient-safe detail view | Print/download dialog is not implemented |
| Analytics | Cohort and monthly views, URL filters, suppression, KPIs, charts, data tables, empty/error states | No saved views or export; SVG labels shrink substantially on narrow screens |
| Admin/settings | Overview, role matrix, audit log, template/microphone/density preferences | Connected backend is still provisional |

### Verification results

- `npm run lint`: passed on the current main snapshot.
- `npm run build`: passed; route chunks were generated and no emitted chunk exceeded 500 kB.
- `npm test -- --run`: one first full-suite run failed the mobile-drawer navigation test (70/71), while the isolated test and a second full run passed (71/71). This is evidence of an intermittent async/navigation test, not a consistently broken drawer.
- Visual review: login, dashboard, recording setup, CS-1042 review, and cohort analytics were inspected at a 1280 × 720 browser viewport. Existing tablet screenshots of review and approval were also inspected.
- Static responsive review: breakpoint classes and overflow behavior were reviewed across clinician, analytics, patient, admin, and shared layout components.

### Recent commit review

Recent work should not be duplicated:

- `6e0ce8d`, `ad003f3`, and `641858b` redesigned SOAP review, transcript evidence, and clarification.
- `a43ba01` hardened recording routes, dialogs, navigation focus/scroll, preferences, failures, code splitting, and tests.
- `d7327f1` substantially improved the patient portal and analytics UI.
- `1370ff7` through `a154e43` addressed GitHub Pages base-path/deployment behavior.
- `146e06a` and `f3e3294` added analytics sorting and dashed-line support.

## Audit findings

### What should be preserved

- The four-stage clinician workflow and separate approval/release decisions.
- Revision-aware mutations and explicit clinician ownership checks.
- Visible simulated-data and simulated-AI labeling.
- Transcript provenance, per-question clarification, and approval blockers.
- URL-backed session and analytics filters.
- Text-and-icon statuses, chart data tables, skip link, reduced-motion support, and route focus restoration.
- The service-contract boundary between UI and future backend work.

### UX and accessibility issues

1. **The documented side-by-side review does not exist at desktop width.** `ClinicalSessionDetailPage.tsx` renders one column and uses the Report, Transcript, and Pipeline tabs at every breakpoint. This makes linked evidence verification serial instead of comparative.
2. **Several custom tablists are incomplete ARIA tab widgets.** Dashboard queue tabs and review workbench tabs lack associated `tabpanel` elements, `aria-controls`, roving focus, and arrow-key navigation.
3. **The clinician dashboard has competing primary actions and high initial density.** New recording appears in the global header and the hero, while the hero also contains Manage all sessions and Review priority. KPI, priority, breakdown, and queue sections compete above the fold.
4. **Recording metadata is applied invisibly.** Department, report template, and symptom controls remain in component state, but their controls are hidden. A clinician cannot confirm or correct these defaults before starting the encounter.
5. **Review actions are not actually persistent.** The code calls the top card a persistent action bar, but it is not sticky. On long clarification/SOAP pages the save state and main action leave the viewport.
6. **Chart interaction is primarily mouse-hover based.** Data tables make values available, but line/column chart hit areas are not keyboard focusable and SVG text scales down with the whole chart on mobile.
7. **Some small controls need a target-size audit.** Utility-bar role switches, small filter pills, dismiss buttons, and inline actions may rely on spacing exceptions rather than consistently meeting the WCAG 2.2 24 × 24 CSS-pixel minimum.
8. **Documentation has drifted.** `docs/demo-walkthrough.md` still says density is not applied and the bundle is monolithic, while both were fixed. `docs/implementation-status.md` reports older test counts and an older baseline.

### Incomplete or deferred functionality

- Connected mode intentionally rejects every service call until backend integration.
- Real server upload, transcription, AI drafting, authentication, authorization, and de-identification are outside the current frontend implementation.
- Request changes preserves feedback/history but regenerates the same demo text.
- Patient print/download, analytics export, and analytics saved views are not implemented.
- Post-finalization addenda/amendments are not implemented.
- No browser end-to-end, automated accessibility, or visual-regression suite is configured in CI. The deploy workflow runs the production build but not lint or tests.

## Public-product benchmark

### Observed patterns

| Product | Verified public observations | Relevance and limits |
|---|---|---|
| Epic MyChart | Groups patient work into health, messaging, scheduling, billing, sharing, and preferences; exposes visit summaries, clinical notes, medications, results, proxy access, notification preferences, and record sharing/download functions. | Strong benchmark for CoSign’s patient portal and task grouping. MyChart is patient-facing; it is not evidence for a clinician AI note-review workflow. |
| Abridge | Publicly describes capture in Epic Haiku and verification of AI drafts in Hyperspace using Linked Evidence. Its product page emphasizes EHR-integrated, evidence-based notes. A published JAMIA Open workflow description reports a web editor where a clinician can edit the draft and open related transcript/audio evidence with one click. | Closest public benchmark for CoSign’s note-and-transcript review. Authenticated product screens were not accessed. |
| Nabla | Public help material describes section-level note editing, dictation for edits, copying individual sections or the whole note, configurable templates, post-generation template updates, regeneration with highlighted edits and undo, patient instructions, and consent guidance. | Strong benchmark for edit efficiency, template control, transparent regeneration, and patient-ready output. Authenticated screens were not accessed. |
| OpenMRS | O3 documentation describes an active-visits and appointments home dashboard, patient banner/flags, visit notes, tasks, tests, charts/tables, configurable forms, modular extension slots, and a shared Carbon-based design system. | Strong benchmark for configurable clinical workflow and patient-context continuity. Public docs do not show an ambient-AI clarification/approval flow. |
| Parkview Health | The public site has a skip link, two-level navigation, short primary navigation, and one prominent Find Care action. Public Parkview MyChart material emphasizes summaries, results, secure messaging, appointments, refills, proxy access, help resources, and both desktop/mobile guidance. | Useful for CoSign’s visual hierarchy, plain language, support, and patient experience. No internal Parkview clinician system was inspected. |

### Comparison with CoSign

| Focus area | CoSign today | Benchmark lesson | Recommendation status |
|---|---|---|---|
| Clinician workflow efficiency | Strong state-driven queue and four-stage flow; dashboard is dense | OpenMRS prioritizes today’s active visits/appointments; Parkview uses one prominent action | Simplify action hierarchy; do not replace the queue |
| Clinical documentation | Complete SOAP editor and revisions | Nabla supports direct section editing and configurable note styles | Surface the already-applied template and make long-form actions persistent |
| AI note review | Strong provenance model but panels are exclusive tabs | Abridge’s public workflow centers linked evidence during review | Restore simultaneous desktop note/evidence review |
| Clarification/approval | Safer and more explicit than the public materials reviewed | Abridge/Nabla both keep clinicians in control of generated notes | Preserve blockers and confirmation dialogs; improve navigation only |
| Analytics | Internally consistent, privacy-suppressed cohort/monthly views | OpenMRS uses both tables and charts; MyChart exposes download/share patterns | Improve mobile charts, then add suppression-safe export |
| Accessibility | Good baseline: labels, focus outlines, skip link, status text, data tables | W3C requires complete keyboard behavior for custom tabs and minimum target sizing | Complete semantics and automate checks |
| Navigation/visual consistency | Shared tokens/components and role-scoped navigation | Parkview uses short navigation and a single dominant action | Reduce repeated primary actions and update stale documentation |

## Prioritized improvement backlog

Difficulty uses **S** (small), **M** (medium), and **L** (large). Estimates are student implementation hours including tests and manual verification.

### 1. P0 — Stabilize main navigation and deployment-path tests

- **Current issue:** The first main-branch full test run intermittently failed after the mobile drawer navigated to the lazy-loaded sessions page; reruns passed. Recent base-path commits are not covered by focused router tests.
- **Proposed solution:** Make the navigation test await the route transition deterministically, add basename/deep-link tests, and run typecheck, lint, tests, and build before deployment.
- **Affected files/pages:** `src/app/__tests__/app-navigation.test.tsx`, `src/app/App.tsx`, `vite.config.ts`, `.github/workflows/deploy.yaml` or a new checks workflow.
- **Research justification:** Reliable navigation is foundational; this item is based on repository evidence rather than a competitor feature.
- **Difficulty:** S
- **Estimate:** 4–6 hours
- **Acceptance criteria:** Five consecutive full test runs pass; root and GitHub Pages basename routes resolve; CI blocks deployment on typecheck/lint/test/build failure.
- **Overlap:** Extends existing unit/component tests and deployment work; does not duplicate them.

### 2. P0 — Restore a true desktop note-and-evidence review layout

- **Current issue:** Report, transcript, and pipeline are exclusive tabs at all widths, despite code comments and documentation describing a two-column workbench.
- **Proposed solution:** At `xl` desktop widths, show SOAP/clarifications and a sticky transcript/evidence pane together; retain the current tabs for tablet and mobile. Keep pipeline status in a collapsible secondary card.
- **Affected files/pages:** `ClinicalSessionDetailPage.tsx`, `TranscriptEvidencePanel.tsx`, `SoapReportEditorPanel.tsx`, `clinical-review-workbench.test.tsx`.
- **Research justification:** Abridge publicly emphasizes Linked Evidence during draft verification; its published workflow description supports one-click access to transcript/audio evidence while editing.
- **Difficulty:** M
- **Estimate:** 12–16 hours
- **Acceptance criteria:** At 1280px and wider, note and selected evidence remain visible simultaneously; selecting a source scrolls/highlights the matching transcript; at 1023px and below the existing tabs remain usable; no horizontal page overflow.
- **Overlap:** Reuses all existing editor, transcript, provenance, and mobile-tab functionality.

### 3. P0 — Complete keyboard and screen-reader behavior for custom tabs

- **Current issue:** Review and dashboard tablists do not implement the complete WAI-ARIA tab pattern.
- **Proposed solution:** Create a small shared accessible tabs utility with `tablist`, `tab`, `tabpanel`, `aria-controls`, `aria-labelledby`, roving `tabIndex`, and Arrow/Home/End behavior. Use pressed buttons instead where content is only filtered and does not behave as a tab panel.
- **Affected files/pages:** `ClinicalSessionDetailPage.tsx`, `ClinicianDashboardPage.tsx`, potentially `AnalyticsPage.tsx`, shared design-system components.
- **Research justification:** The W3C ARIA Authoring Practices tab pattern specifies associated tab panels and arrow-key focus behavior.
- **Difficulty:** M
- **Estimate:** 8–12 hours
- **Acceptance criteria:** Keyboard users can move within each tablist with arrow keys; only the active tab is in the normal tab sequence; each tab controls a named panel; screen-reader labels announce selection and panel relationships.
- **Overlap:** Corrects semantics around existing tab/filter behavior; no feature duplication.

### 4. P1 — Make review status and actions persistent on long notes

- **Current issue:** Save state, Request changes, and Save Draft leave the viewport during long clarification and SOAP review.
- **Proposed solution:** Add a compact sticky review toolbar on desktop and a bottom action bar on small screens showing revision, unsaved state, open blockers, Save, and Continue to final review. Disable Save when there is nothing new to save unless “mark reviewed” is intentionally separated.
- **Affected files/pages:** `ClinicalSessionDetailPage.tsx`, `SoapReportEditorPanel.tsx`, `tokens.css`.
- **Research justification:** Nabla’s public workflow supports direct section editing and completion actions close to the note. AHRQ usability guidance recommends keeping task-relevant information and controls available and limiting unnecessary navigation effort.
- **Difficulty:** M
- **Estimate:** 8–12 hours
- **Acceptance criteria:** Save/blocker status remains visible while editing any SOAP section; bar never covers focused fields; mobile safe-area spacing is respected; existing unsaved-change guards and revision rules still pass.
- **Overlap:** Consolidates existing duplicate Save controls; does not change domain logic.

### 5. P1 — Expose applied recording metadata and template choice

- **Current issue:** Department, report template, and primary symptom are present in state but hidden in the encounter form, so defaults can silently shape the generated record.
- **Proposed solution:** Show a concise “Visit details” summary with an Edit disclosure. Keep patient, visit reason, category, department, symptom, and note template visible before consent confirmation.
- **Affected files/pages:** `CaptureEncounterForm.tsx`, `ClinicalRecordingStudio.tsx`, `SettingsPage.tsx`, capture tests.
- **Research justification:** Nabla publicly supports configurable note templates and custom instructions; OpenMRS uses configurable clinical forms. Both patterns favor visible configuration over silent defaults.
- **Difficulty:** S
- **Estimate:** 6–8 hours
- **Acceptance criteria:** Clinician can review and change all metadata for a new encounter; existing visits remain immutable where required; the saved session and generated report use the displayed values; no hidden form controls remain.
- **Overlap:** Surfaces existing fields and preferences rather than adding a second setup flow.

### 6. P1 — Simplify dashboard action hierarchy

- **Current issue:** New recording appears in both global navigation and the dashboard hero; three hero actions compete with the priority review task, and the queue begins below several summary blocks.
- **Proposed solution:** Keep New recording as the single global primary action. Make the hero’s primary action the highest-priority clinical task, demote Manage all sessions to a text link, and collapse or move the breakdown into the existing Reports & review page.
- **Affected files/pages:** `ClinicianDashboardPage.tsx`, `TopBar.tsx`, `ReviewQueuePage.tsx`, dashboard tests.
- **Research justification:** Parkview’s public navigation uses one prominent action; OpenMRS surfaces today’s active visits and appointments on the home dashboard.
- **Difficulty:** S
- **Estimate:** 6–10 hours
- **Acceptance criteria:** Exactly one visually dominant New recording action appears in the desktop header/dashboard region; the top actionable visit is reachable in one click; KPI values and queue filters remain unchanged; mobile layout remains scroll-safe.
- **Overlap:** Reprioritizes existing links and sections; no route or queue rebuild.

### 7. P1 — Improve clarification navigation without weakening safety gates

- **Current issue:** Long question cards repeat context, and transcript inspection changes tabs. There is no “next unresolved” control after saving one answer.
- **Proposed solution:** Add previous/next unresolved navigation, a compact question index, and persistent selected-evidence context. Keep per-question Save, bulk Save, reopen, minimum response validation, and approval blocking.
- **Affected files/pages:** `ClarificationWorkbenchPanel.tsx`, `ClinicalSessionDetailPage.tsx`, `TranscriptEvidencePanel.tsx`.
- **Research justification:** Abridge’s linked evidence pattern emphasizes quick verification; Nabla’s editor emphasizes section-by-section review. CoSign’s explicit clarification safety model is already stronger and should be preserved.
- **Difficulty:** M
- **Estimate:** 8–12 hours
- **Acceptance criteria:** User can move through unresolved questions without returning to the top; saved answers update counts and focus predictably; source evidence remains highlighted; approval remains blocked until all questions are saved.
- **Overlap:** Extends the existing clarification workbench; does not replace it.

### 8. P1 — Make analytics charts responsive and keyboard-operable

- **Current issue:** SVG charts scale their 11-unit labels with the entire 640-unit view box, making labels very small on phones. Tooltips respond to mouse hover but not keyboard focus or touch.
- **Proposed solution:** Use responsive label density or a minimum plot width with contained horizontal scrolling, add focusable data points/hit targets with accessible names, and support tap/focus tooltips. Keep the existing table toggle.
- **Affected files/pages:** `ColumnChart.tsx`, `LineChart.tsx`, `chart-utils.tsx`, `AnalyticsPage.tsx`.
- **Research justification:** OpenMRS documents both tabular and chart views; W3C keyboard guidance requires custom interactive widgets to provide keyboard behavior.
- **Difficulty:** M
- **Estimate:** 8–12 hours
- **Acceptance criteria:** Axis/category text remains legible at 375px; every plotted value is reachable with keyboard and touch; tooltip state is not hover-only; data tables still expose all values; suppression labels remain intact.
- **Overlap:** Improves existing charts and accessible tables.

### 9. P1 — Audit and normalize interactive target sizes

- **Current issue:** Several utility links, pills, dismiss controls, and small inline actions may be below 24 × 24 CSS pixels or depend on spacing exceptions.
- **Proposed solution:** Add a shared minimum interactive target token/class, enlarge hit areas without increasing visual density, and test the utility bar, filters, chart controls, evidence chips, dialogs, and mobile drawer.
- **Affected files/pages:** `tokens.css`, `TopBar.tsx`, `DemoSimulationBar.tsx`, chart components, dashboard/session filters, review panels.
- **Research justification:** WCAG 2.2 Success Criterion 2.5.8 defines a 24 × 24 CSS-pixel minimum target with limited exceptions.
- **Difficulty:** S
- **Estimate:** 5–8 hours
- **Acceptance criteria:** All non-inline interactive controls meet the minimum or have a documented spacing/equivalent-control exception; focus outlines remain visible; no new wrapping or overflow at 375px.
- **Overlap:** Extends the existing focus and accessibility token system.

### 10. P1 — Add end-to-end responsive and accessibility checks

- **Current issue:** Existing tests cover domain and component behavior well, but no real-browser suite checks focus order, dialogs, deep links, mobile/tablet layout, chart tables, or the full approval/release path.
- **Proposed solution:** Add a small Playwright suite at 375, 768, and 1280 widths plus automated axe checks on representative states. Run it in CI after unit tests.
- **Affected files/pages:** New end-to-end test configuration/specs, CI workflow, critical clinician and analytics routes.
- **Research justification:** The intermittent navigation test and current manual-only accessibility notes show the value of browser-level regression coverage.
- **Difficulty:** M
- **Estimate:** 12–16 hours
- **Acceptance criteria:** CI covers login→dashboard, recording consent gate, review/clarification, approval/release, analytics table toggle, invalid routes, and mobile navigation; no serious/critical axe findings on audited pages.
- **Overlap:** Complements rather than replaces the 71 Vitest tests.

### 11. P2 — Add suppression-safe analytics export and saved-view shortcuts

- **Current issue:** Analytics filters are shareable through the URL, but there is no explicit copy-view control, saved view, or export. Existing documentation lists these as deferred.
- **Proposed solution:** Start with “Copy link to this view” and CSV export of the currently displayed aggregate tables. Preserve suppressed values as `Suppressed (<5)` rather than exposing counts.
- **Affected files/pages:** `AnalyticsPage.tsx`, analytics service contract/model, analytics tests.
- **Research justification:** MyChart publicly supports downloading/sending visit summaries; Nabla exposes copy/export patterns. For CoSign, export must remain aggregate and suppression-aware.
- **Difficulty:** M
- **Estimate:** 10–14 hours
- **Acceptance criteria:** Export matches active filters and view; suppressed cells never reveal hidden counts; filename includes view/date scope; copied URL restores the same filters; export is unavailable while data is loading/erroring.
- **Overlap:** Extends existing URL filters and tables; no duplicate analytics engine.

### 12. P2 — Add patient-safe print/download for released reports

- **Current issue:** The patient report detail page is complete, but the planned print dialog is missing.
- **Proposed solution:** Add Print/Save as PDF using a patient-specific print layout and a confirmation explaining what is included. Reuse the released report model only.
- **Affected files/pages:** `PatientReportDetailPage.tsx`, `tokens.css`, patient portal tests.
- **Research justification:** MyChart publicly supports viewing, downloading, and sending visit summaries; Nabla publicly supports editable patient instructions and PDF generation.
- **Difficulty:** S–M
- **Estimate:** 6–10 hours
- **Acceptance criteria:** Printed output contains patient name, encounter, clinician-approved summary, medications/instructions, and release metadata; it excludes transcript, raw audio, internal clarification notes, and unreleased content; print preview works at Letter/A4 widths.
- **Overlap:** Implements a documented deferred Figma item; it does not replace the patient report page.

### 13. P2 — Add revision-to-revision change highlighting

- **Current issue:** CoSign can compare against the original AI draft and list revisions, but Request changes produces identical demo text and there is no general revision diff.
- **Proposed solution:** Add a read-only section diff between the current and selected revision. For the demo regeneration path, apply a clearly labeled deterministic change derived from the request reason or keep the same text but explicitly say “No text changed.”
- **Affected files/pages:** `SoapReportEditorPanel.tsx`, `ClinicalSessionDetailPage.tsx`, demo review service/fixtures, revision tests.
- **Research justification:** Nabla publicly documents highlighted edits after regeneration and Undo. Transparent changes reduce the effort required to verify regenerated content.
- **Difficulty:** M
- **Estimate:** 12–16 hours
- **Acceptance criteria:** Additions/removals are perceivable without color alone; screen readers receive a text summary; original/current revision labels are unambiguous; no prior revision is overwritten.
- **Overlap:** Extends the existing original-draft comparison and revision history.

### 14. P2 — Reconcile implementation documentation with main

- **Current issue:** Test counts, density behavior, and bundle/code-splitting notes are stale across existing docs.
- **Proposed solution:** Update the walkthrough/status documents, add a compact implemented/deferred matrix, and link this research report from the README.
- **Affected files/pages:** `README.md`, `docs/demo-walkthrough.md`, `docs/implementation-status.md`, `docs/frontend-architecture.md`.
- **Research justification:** Prevents future contributors from rebuilding completed work or reporting fixed limitations.
- **Difficulty:** S
- **Estimate:** 3–5 hours
- **Acceptance criteria:** Documents match current routes, 71-test baseline, applied density, route chunks, analytics/patient redesign, and known connected-mode limits.
- **Overlap:** Maintenance of existing documentation; no application change.

## Recommended 2–3 week implementation plan

The recommended single-student core is approximately 54–79 hours, with a 6–8 hour browser-test slice if capacity remains:

### Week 1 — safety and review foundation

- Backlog 1: stabilize navigation/base-path tests.
- Backlog 2: desktop note-and-evidence layout.
- Backlog 3: accessible tab behavior.

### Week 2 — workflow efficiency

- Backlog 4: persistent review actions.
- Backlog 5: visible recording metadata.
- Backlog 9: target-size audit while the shared controls are already being touched.

### Week 3 — responsive quality and regression coverage

- Backlog 8: responsive, keyboard-operable charts.
- Backlog 10: a focused smoke/axe subset, scaled to 6–8 hours if capacity allows.
- Backlog 14: documentation reconciliation.

Backlogs 6, 7, and 11–13 are good stretch items or a follow-on sprint. Export and print are more valuable than additional decorative redesign. Connected-mode API work should be planned with the backend team and is not included in this frontend-only sprint.

## November 24, 2026 addendum — Epic, RediMed, and American Red Cross benchmark

### Addendum scope and method

This addendum preserves the November 15 audit above and adds a focused comparison of three requested public web experiences:

- Epic’s public MyChart discovery, MyChart Central sign-in, help, and patient-experience pages;
- RediMed’s public Lutheran Health Physicians urgent-care portal page and the RediMed-branded athenahealth pre-authentication and login surfaces; and
- the American Red Cross public website, account router, and publicly visible account descriptions.

The review was performed on November 24, 2026. Public pages were inspected in a desktop browser; the MyChart Central login was also checked at a 390 × 844 mobile viewport. No credentials, personal information, forms, or account registrations were submitted. CoSign was reviewed from the current source and in a local browser at `/login`, `/clinician/dashboard`, `/clinician/sessions/CS-1042`, and `/patient`.

This is a qualitative UX benchmark, not a conformance certification or security assessment. Public accessibility statements are reported as claims by their publishers; they are not treated as proof that every reviewed page conforms.

### Evidence boundaries and important distinctions

| Organization/product | Publicly observed in this addendum | Not observed; do not infer |
|---|---|---|
| Epic | MyChart organization finder, MyChart Central login, public help, and Epic’s public patient-experience descriptions | An authenticated MyChart account, Epic Hyperspace, Haiku, clinician charting, production organization configuration, or any restricted UserWeb material |
| RediMed | Lutheran Health Physicians’ RediMed portal instructions; athenaPatient landing page; RediMed-branded athenahealth email/password login | A signed-in patient chart, messages, results, billing details, clinician EHR, staff scheduling, or RediMed clinical documentation workflow |
| American Red Cross | Public service navigation, the four-destination account router, descriptions of account capabilities, Volunteer Connection public entry pages, and accessibility/privacy statements | A clinical patient portal, clinician documentation software, or authenticated donation, blood, training, or volunteer dashboards |

Epic is a healthcare software vendor, while RediMed is an urgent-care brand using third-party portal infrastructure. The American Red Cross is not a clinical documentation competitor; it is useful here only as a benchmark for complex service routing, account segmentation, brand hierarchy, help, and accessibility.

### Epic public UX benchmark

#### Login and authentication

Publicly accessible observations:

- [Find your MyChart](https://www.mychart.org/l/en-us/login/) makes organization discovery the primary task, with one prominent search field for organization name, state, or country. “Log in with Epic ID” is a distinct secondary path rather than another field in the search form.
- [MyChart Central](https://central.mychart.org/MyChart/Authentication/Login) presents a narrow, centered authentication card with Epic ID, password, show-password control, “Forgot login information?”, a full-width Log in action, passkey login, Help, Sign up, language selection, and a high-contrast theme link.
- The MyChart Central login retained the same task order at 390 × 844: brand, language, credentials, recovery, primary login, passkey, explanation/help/sign-up, then app links. The form filled the mobile width without requiring horizontal navigation.
- Epic’s [public help](https://www.mychart.org/l/en-us/help/?decisionTreeExpanded=1&patientHelpCurrent=account) documents activation-code and self-sign-up, username/password recovery, two-step verification help, biometrics, passcodes, passkeys, trusted-device settings, lockout recovery, and account settings. These are documented capabilities, not features exercised during this review.
- [Epic’s patient-experience page](https://www.epic.com/software/patient-experience/) describes MyChart Central as one Epic ID across linked MyChart organizations. It also makes clear that deeper implementation resources require a restricted UserWeb login.

UX interpretation for CoSign:

- Authentication is visually separated from product education. The sign-in screen has one dominant task and only a few contextual escape routes.
- Account recovery and alternative authentication are placed in the authentication context, not hidden in a general settings page.
- A single identity can connect multiple organizational accounts, but organization context remains visible and selectable.
- Epic’s public clinician software is restricted. CoSign should not claim that its clinician navigation, note review, or dashboard matches Hyperspace based on these patient-facing pages.

#### Healthcare portal navigation and account management

Public help groups patient tasks around access, appointments, eCheck-In, sharing, linked apps/devices, proxy access, linked accounts, personal information, and security settings. Epic’s public page also describes scheduling, communication, online payment, remote monitoring, record sharing, and patient education. Availability varies by healthcare organization; the MyChart finder explicitly warns that not every organization offers every feature.

The strongest pattern for CoSign is not to copy the full MyChart feature breadth. It is to make account, organization, security, linked access, and support discoverable while keeping CoSign’s released-report experience narrow.

#### Visual hierarchy, branding, accessibility, and responsiveness

- The finder uses a calm blue/pink healthcare palette, a large plain-language heading, a wide search control, and one secondary account card. The page is much less information-dense than CoSign’s current role hub.
- The authentication screen retains MyChart/Epic identity while reducing navigation to login-related tasks. Primary, recovery, passkey, help, and sign-up actions are visually distinct.
- A skip link was exposed in the accessibility tree on the MyChart finder. The login exposed explicit field labels, show-password state, language selection, help, and high-contrast theme access.
- Only the public login was checked at a mobile viewport. Authenticated MyChart responsiveness was not evaluated.

### RediMed public UX benchmark

#### Portal discovery and enrollment

The official [MedStat and RediMed patient portal page](https://www.lutheranhealthphysicians.com/patient-portal-uc) says patients can review urgent-care visit details, communicate with the clinic, and store critical health information. It states that enrollment starts during check-in: the patient provides an email address, receives a portal email within a few days, creates a password, and can then access visit information and test results.

Specific public observations:

- The Lutheran page uses two navigation tiers, breadcrumbs, a service-specific left navigation column, and a descriptive content column.
- The content clearly separates new enrollment instructions from “Already signed up?” links.
- It routes visits after September 18, 2023 to separate MedStat and RediMed athenahealth portals and retains a distinct legacy link for older visits. This is an important continuity pattern, but also creates version/vendor fragmentation.
- The [RediMed portal landing page](https://patient.athenahealth.com/29579-1/) places an emergency message above a centered card with exactly three choices: Log in, Create an Account, and Pay a bill. Spanish, accessibility, privacy, and terms links are in the footer.
- Selecting Log in led to an athenahealth identity form that retained “RediMed” as the destination context and exposed email, password, show-password, Log In, Sign up, and Forgot Password.

UX interpretation for CoSign:

- The handoff preserves enough destination context to reassure the user that an external identity provider is still taking them to RediMed.
- Enrollment instructions explain the prerequisite and expected next step before the user reaches authentication.
- Emergency guidance is prominent and appropriately separate from routine portal access.
- Portal fragmentation by encounter date is a cautionary example: CoSign should avoid making patients know which backend, deployment, or record version owns a report.

#### Visual hierarchy, accessibility, and limitations

- The public Lutheran page is information-heavy and uses a conventional healthcare-site hierarchy. Its portal content is readable, but the global navigation, local service navigation, breadcrumbs, and large footer compete with the sign-in task.
- The athenaPatient landing and identity form are substantially more focused: a single centered card, generous whitespace, full-width primary action, and a small number of secondary paths.
- Lutheran Health Physicians publishes an [ADA Digital Accessibility Statement](https://www.lutheranhealthphysicians.com/ada-accessibility) that identifies WCAG 2.0/2.1 Level AA as its target and provides phone/form feedback channels. The portal landing links to an [athenahealth accessibility statement](https://www.athenahealth.com/resources/accessibility). These statements were not independently validated.
- RediMed’s public portal was inspected only before authentication. Responsive behavior was not reliably verified in the browser tooling, so no mobile-layout conclusion is made.

### American Red Cross public UX benchmark

#### Account routing and authentication model

The [American Red Cross sign-in page](https://www.redcross.org/sign-in.html) does not assume that “account” means one product. It first asks the user to select the relevant service context through four tabs:

| Public account destination | Publicly stated purpose |
|---|---|
| Training Services | Complete classes, review course history/certificates, and find courses/materials |
| Financial Donations | View tax receipts and donation history and manage recurring donations |
| Blood Donation | Schedule/manage appointments, track donation history, and view mini-physical results; separate leader/hospital access is also referenced |
| Volunteer Connection | Access volunteer resources, news, and opportunities |

Specific observations:

- The selected service tab changes the explanation, illustration, and one explicit sign-in action. In the accessibility tree, the controls were exposed as tabs with selected state and associated content.
- The page keeps the Red Cross global navigation and bold red/black/white brand system visible. This provides strong brand continuity but makes the sign-in page busier than MyChart Central or athenahealth.
- Service labels are written in user language rather than vendor or identity-system terminology.
- Financial-donation access includes a Spanish password-help link. Volunteer support pages publish a helpline for account issues.
- The public Volunteer Connection intake page explains a staged application flow: application/profile credentials, contact verification, policy agreement, and background check where required. A returning applicant is told that sign-in returns them to where they left off.

#### Account management, accessibility, and limitations

- Public Red Cross material describes management of recurring donations, personal information, appointments, volunteer opportunities/hours, and training certificates. Those authenticated interfaces were not entered or inspected.
- The direct financial-account URL rendered the global header but no account content in the automated browser. This is documented as an access/rendering limitation; no conclusions are drawn about the donor login form itself.
- The Red Cross [accessibility statement](https://www.redcross.org/accessibility.html) states a WCAG 2.1 Level AA goal and provides `accessibility@redcross.org` for feedback. The public site exposed a skip link and labeled primary controls in the accessibility tree.
- Responsive behavior for the sign-in router was not reliably verified in the browser tooling, so desktop observations should not be generalized to mobile.
- The Red Cross site is not evidence for clinical record review, clinician sign-off, patient-release safety, or EHR interaction. Its value to CoSign is account/service routing and brand consistency only.

### Cross-site comparison against current CoSign

| Focus | Epic/MyChart public pages | RediMed public pages | American Red Cross public pages | CoSign current implementation |
|---|---|---|---|---|
| Entry task | Find an organization or use Epic ID | Understand enrollment, then enter the RediMed portal | Choose the service/account context | Choose among four demo personas, several quick links, global role shortcuts, and multiple workspace CTAs |
| Authentication | Epic ID/password, passkey, recovery, sign-up, help, language, high contrast | athenahealth email/password with RediMed context, sign-up, recovery | Different downstream systems by service | No production authentication; client-side demo role switching only |
| Account context | Linked organizations and account settings | RediMed brand survives third-party identity handoff | Service context selected before sign-in | Active persona is visible, but role switching behaves like authentication and would be unsafe/confusing in production |
| Patient navigation | Broad self-service ecosystem; features vary by organization | Visit details, clinic communication, stored health information, test results are publicly described | Not a patient portal | Strong released-summary overview, reports, and visit history; no patient profile/security/support/preferences area |
| Clinician workflow | Restricted; not benchmarked here | Not public | Not applicable | Public local demo exposes capture, evidence-backed SOAP review, clarifications, approval, release, and analytics |
| Hierarchy | Focused authentication and organization discovery | Focused portal card after a denser public-site handoff | Strong service segmentation but busy global chrome | Strong branding and workflow cues, but the role hub and clinician dashboard have competing actions and high information density |
| Accessibility evidence | Skip link, labeled controls, language, high-contrast option; mobile login checked | Accessibility statements and labeled pre-auth controls | Skip link, semantic tabs, published WCAG goal | Skip link, visible focus, role-scoped nav, accessible mobile tabs, live regions, and responsive drawer; real-browser accessibility regression suite still absent |

### Current CoSign implementation refresh

The following corrects implementation drift in the November 15 findings without deleting the historical record above:

- **Implemented since the earlier audit:** `ClinicalSessionDetailPage.tsx` now renders a true two-column report/transcript workbench at `lg` widths and keeps a three-tab mobile/tablet mode.
- **Implemented since the earlier audit:** the review tabs and dashboard queue use complete tab/panel relationships and shared keyboard navigation behavior.
- **Implemented since the earlier audit:** `SoapReportEditorPanel.tsx` now provides a sticky draft action/status bar.
- **Implemented since the earlier audit:** `CaptureEncounterForm.tsx` exposes patient, department, documentation template, visit reason, clinical category, and primary symptom before consent.
- **Still current:** the clinician dashboard shows New recording in both the sticky global header and the hero, alongside Manage all sessions and Review priority. The locally rendered dashboard remains dense above the queue.
- **Still current:** `/login` is a polished demonstration hub, not an authentication interface. It contains the simulation notice, utility role switcher, five portal-navigation choices, two hero CTAs, seven quick links, four role cards, and another clinical-session CTA. This is useful for capstone exploration but too complex to become a production sign-in page.
- **Still current:** `AuthProvider.tsx` resolves users from fixed demo fixtures and `RoleGuard.tsx` protects routes only within the client demo. There are no credentials, session timeout, MFA/passkey, recovery, sign-out, organization selection, or server-enforced authorization flows.
- **Still current:** patient navigation is intentionally narrow and clear—Overview, My reports, and Visit history—but there is no patient account/profile, security, notification, proxy-access, support, or communication area.
- **Still current:** clinician/admin Settings controls only default note template, preferred microphone, and interface density. The admin users page explicitly labels real account management as future identity-service work.

### What CoSign should adopt, adapt, and avoid

| Decision | Pattern | CoSign application |
|---|---|---|
| Adopt | MyChart Central’s single-task login hierarchy | Use a compact authentication card with organization context, recovery/help, and optional stronger authentication; move product exploration out of the critical sign-in path |
| Adopt | RediMed’s branded third-party handoff | If CoSign uses enterprise SSO/EHR launch, preserve organization/workspace name and explain where the user is going before redirecting |
| Adopt | Red Cross service-first routing | After identity is known, route users to the workspace or task their entitlements support; use human task labels rather than internal role codes |
| Adapt | MyChart linked-account context | Show active organization, department, patient/proxy context, and connected source clearly; do not attempt a full multi-organization hub in the capstone unless required |
| Adapt | RediMed enrollment explanation | Explain invite/activation prerequisites, expected email/SMS, support path, and what data becomes available after activation |
| Preserve | CoSign’s explicit clinician-in-the-loop gates | Keep clarification blockers, revision history, separate approval/release, and evidence provenance; none of the public benchmarks justify weakening them |
| Avoid | RediMed’s date/vendor fragmentation | Do not ask users to choose a portal based on encounter date or backend; normalize released reports behind one CoSign history |
| Avoid | Treating demo role switching as production authentication | In production, identity, authorization, organization membership, and context selection must be distinct and server enforced |
| Avoid | Copying Red Cross global-site density into a clinical task | Keep service routing concise and remove marketing, social sharing, and unrelated global navigation from authenticated clinical workspaces |

### Actionable recommendations for CoSign

#### A. P0 — Separate the demo role hub from the future production sign-in

- Keep the existing `/login` experience as a clearly named **Demo role hub** for capstone review.
- Define a separate future `/sign-in` shell with organization/SSO context, a primary sign-in action, recovery/help, privacy/security links, and a visible “Use demonstration workspace” secondary path.
- Do not relabel the current role cards as authentication. `switchDemoRole` is a simulation and must remain presented as such.
- **Acceptance criteria:** no production-looking page implies that choosing Clinician, Patient, Analyst, or Admin authenticates or authorizes a real user; demo state remains unmistakable before and after entry.

#### B. P0 — Design the identity, entitlement, and workspace-context states before backend integration

Document and prototype these states before implementation:

1. invited but not activated;
2. SSO/EHR launch;
3. email/password or passkey, if supported;
4. MFA challenge;
5. forgot/reset credentials;
6. locked/expired session;
7. one role/one organization;
8. multiple authorized workspaces or departments;
9. patient proxy/delegate access;
10. no authorized workspace and support escalation.

Epic’s public help is a useful inventory, but the exact authentication methods must be chosen with the backend/security team. Frontend mockups must not promise passkeys, biometrics, MFA, or proxy access until the identity architecture supports them.

#### C. P0 — Replace the production role switcher with an account/workspace menu

- For production, show avatar/name, current role, organization, department, Settings, Help, and Sign out.
- Offer a workspace/department switch only when the signed-in account is entitled to more than one context.
- Require an explicit context confirmation when switching could change the patient population or permissions.
- Retain the current one-click demo role switcher only in demo mode.
- **Acceptance criteria:** a patient cannot expose clinician/admin routes by selecting a client-side role; active organization and role are announced in the page and to assistive technology.

#### D. P1 — Simplify CoSign’s first-screen hierarchy

- Reduce the future sign-in view to brand, organization context, one sentence of value, the authentication action, recovery/help, and a secondary demo link.
- On the existing demo hub, demote duplicate top-level portal-navigation buttons or quick links so the four persona cards remain the obvious exploration choice.
- Keep the synthetic-data notice, but shorten repeated “demo/synthetic” explanations after the first clear disclosure.
- **Benchmark basis:** MyChart Central and athenahealth both use a narrow centered task; Red Cross adds service selection only because it truly routes to different account systems.

#### E. P1 — Complete account and support affordances appropriate to CoSign’s scope

- Add a role-appropriate Account & security destination to the design inventory, separate from workspace preferences.
- Patient minimum: name/contact display, communication preferences, privacy/help links, linked/proxy access status if supported, and sign out.
- Clinician minimum: name/credentials, organization/department, session/security status, help, and sign out. Keep microphone/template/density under Workspace preferences.
- Admin minimum: identity-provider status, role assignments, activation state, and immutable audit references; real mutations must wait for backend authorization.

#### F. P1 — Keep clinician navigation task-first and remove competing primary actions

- Preserve Dashboard, Clinical sessions, Reports & review, Analytics, Settings, and the global New recording CTA.
- Remove or demote the duplicate New recording button in the dashboard hero. Make the hero’s dominant action the highest-priority clinical task.
- Keep the newly implemented split review, keyboard tabs, sticky save state, and visible encounter metadata.
- **Acceptance criteria:** one visually dominant capture action per viewport; priority review remains one click away; workflow safety states are not compressed into color-only indicators.

#### G. P1 — Strengthen the patient portal without recreating MyChart

- Preserve Overview, My reports, and Visit history as the core CoSign scope.
- Add Profile & preferences and Help/Contact care team only when backed by real routes and support ownership.
- Surface release notifications and document availability states; keep unreleased drafts, transcript/audio, and internal clarification content excluded.
- Continue the existing patient-safe care-plan hierarchy: latest visit, medications, tests, follow-up, and contact guidance.
- Do not add appointments, billing, broad messaging, or full medical-record management merely because MyChart offers them; those are out of scope unless CoSign becomes a general patient portal.

#### H. P1 — Make connected-system handoffs explicit

For a future Epic/SSO/EHR launch, show:

- source system and organization;
- signed-in user and role;
- active patient/encounter when launched in context;
- what will be opened or shared;
- a safe return path; and
- an error/recovery path if context or authorization is missing.

This adapts the reassuring RediMed→athenahealth handoff while avoiding its encounter-date fragmentation.

#### I. P1 — Add responsive and accessibility regression coverage for entry/account flows

- Test the demo hub, future sign-in, account menu, patient overview, clinician dashboard, review workbench, and session-expired state at 360/390, 768, 1024, and 1280 pixels.
- Add keyboard tests for service/workspace selection, tab order, drawers, recovery/help, account menus, and dialogs.
- Add automated accessibility checks plus manual screen-reader review of identity/context announcements and errors.
- Preserve the current skip link, focus indicators, live regions, text-plus-icon status, and mobile drawer.
- Treat third-party accessibility statements as vendor evidence only; CoSign still needs its own WCAG 2.2 AA target and verification.

#### J. P2 — Resolve existing patient portability gaps

- Implement the previously identified patient-safe print/download flow for released reports.
- Consider “Copy link to this view” only for non-sensitive aggregate analytics, never patient reports without an authenticated, expiring access model.
- If multiple organizations are later supported, present one normalized history with visible source labels instead of separate portals by vendor/date.

### Recommended sequencing

1. **Now, documentation/design only:** A–D, including a production authentication state diagram and low-fidelity sign-in/account menu mockups.
2. **Next frontend sprint after backend/security alignment:** C, E, and H with real service contracts and server-enforced authorization.
3. **Parallel usability sprint:** F, G, and I, which improve current demo clarity without pretending production authentication exists.
4. **Follow-on:** J plus analytics export and remaining end-to-end coverage from the original backlog.

No application code was modified for this benchmark addendum.

## Sources

### Product sources

- [Epic MyChart — Explore features](https://www.mychart.org/l/en-us/explore/)
- [Epic — Patient Experience](https://www.epic.com/software/patient-experience/)
- [Abridge — Generative AI for Clinical Conversations](https://www.abridge.com/product)
- [JAMIA Open — clinician perspectives and Abridge workflow](https://academic.oup.com/jamiaopen/article/8/1/ooaf013/8029407)
- [Nabla — Reviewing and editing generated notes](https://help.nabla.com/en/articles/4857090)
- [Nabla — Choosing a note template](https://help.nabla.com/en/articles/4856834)
- [Nabla — Regenerating a note](https://help.nabla.com/en/articles/5157570)
- [Nabla — Patient instructions](https://help.nabla.com/en/articles/769346)
- [OpenMRS O3 — Introduction and principles](https://o3-docs.openmrs.org/en-US/docs/introduction/)
- [OpenMRS O3 — Key repositories and UI modules](https://o3-docs.openmrs.org/en-US/docs/key-repositories/)
- [OpenMRS Guide — Patient dashboard](https://guide.openmrs.org/collecting-data/the-patient-dashboard-in-depth/)
- [Parkview Health — Public home page](https://www.parkview.com/)
- [Parkview Health — MyChart information](https://www.parkview.com/medical-services/virtual-health/mychart)
- [Parkview Health — MyChart Help Center](https://www.parkview.com/medical-services/virtual-health/mychart/mychart-help-center)
- [Epic MyChart — Find your MyChart](https://www.mychart.org/l/en-us/login/)
- [Epic MyChart Central — Public login](https://central.mychart.org/MyChart/Authentication/Login)
- [Epic MyChart — Account and login help](https://www.mychart.org/l/en-us/help/?decisionTreeExpanded=1&patientHelpCurrent=account)
- [Lutheran Health Physicians — MedStat and RediMed patient portal](https://www.lutheranhealthphysicians.com/patient-portal-uc)
- [RediMed athenaPatient — Public portal landing](https://patient.athenahealth.com/29579-1/)
- [Lutheran Health Physicians — ADA Digital Accessibility Statement](https://www.lutheranhealthphysicians.com/ada-accessibility)
- [athenahealth — Accessibility](https://www.athenahealth.com/resources/accessibility)
- [American Red Cross — Account sign-in router](https://www.redcross.org/sign-in.html)
- [American Red Cross — Volunteer intake overview](https://volunteerconnection.redcross.org/?nd=intake_content)
- [American Red Cross — Accessibility](https://www.redcross.org/accessibility.html)
- [American Red Cross — Privacy policy](https://www.redcross.org/privacy-policy.html)

### Accessibility and usability sources

- [W3C WAI — Tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)
- [W3C WAI — WCAG 2.2 target size minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)
- [W3C WAI — Developing a keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/)
- [AHRQ — Electronic Health Record Usability: Evaluation and Use Case Framework](https://digital.ahrq.gov/sites/default/files/docs/citation/09-10-0091-1-EF.pdf)

