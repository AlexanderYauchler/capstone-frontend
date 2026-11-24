# Demo authentication architecture

CoSign's login is a front-end demonstration of role-based access, not an
authentication system. Demo identities and clinical records are fictional.
The login form validates required fields for usability, but credentials are
never submitted, stored, or sent to an API. The page explains that production
sign-in is unavailable and directs users to the explicit demo-workspace choices.

## Supported demo roles

The login page offers four synthetic identities:

| Role | Demo workspace |
|---|---|
| Clinician | Clinical dashboard, sessions, review, analytics, and settings |
| Patient | Patient overview, released reports, and visit history |
| Administrator | Administration and shared settings |
| Analyst | Aggregate healthcare analytics |

Selecting a role updates the demo authentication service and opens that role's
workspace. The shared demo role switcher in the workspace navigation is also
available to demonstrate transitions between personas. It is not a privilege
escalation or an account-management feature.

## Architecture and session persistence

- `ServiceProvider` selects the demo service implementation when the app is in
  demo mode and exposes the active role as an external store subscription.
- `AuthProvider` resolves that role to one of the synthetic demo users and
  exposes the current user, authentication state, role-switch action, and
  sign-out action to React components.
- `DemoStore` persists the demo application state, including the active role,
  under `cosign_synthetic_demo_state_v1` in browser `sessionStorage`. This
  survives reloads in the same tab, and ends when the tab's session storage is
  cleared or the tab session ends. It is not shared across browser tabs.
- Signing out persists a `null` active role while retaining the synthetic
  clinical demo data. Signing back into a demo workspace therefore does not
  imply that data has been reset.

The state in `sessionStorage` is untrusted client data. It contains demo state
only and must never be treated as proof of identity or authorization.

## Protected routes

`RoleGuard` wraps workspace route groups. A signed-out visitor is redirected to
`/login`; a signed-in visitor with the wrong role sees an access-restricted
screen and may return to their own workspace or switch demo role.

| Route scope | Allowed roles |
|---|---|
| `/clinician/*` | Clinician |
| `/patient/*` | Patient |
| `/analyst/analytics` | Analyst |
| `/admin` | Administrator |
| `/settings` | Clinician, Administrator |

The `/login` route and the role guard provide user-interface routing only.
They do not protect API calls or data, and the demo role-switching controls are
intentionally not production authorization.

## Account information and logout

The account menu in the workspace utility bar identifies the active demo
persona and shows the synthetic email address, role, organization, and account
title. It also labels the identity and records as fictional. The menu supports
keyboard navigation, Escape to close and restore focus, and is sized to fit
small viewports.

Choosing **Sign out** calls the demo auth service, writes a null active role to
the demo store, clears the in-memory React Query cache, and replaces the current
route with `/login`. A subsequent attempt to open a protected route is
redirected to login. This is demo state cleanup, not server-side session
revocation.

## Future backend integration requirements

Production authentication and authorization remain out of frontend scope.
Before enabling connected sign-in:

1. Replace the preview submit handler with the agreed backend authentication
   flow. Do not send credentials to an endpoint until the backend contract and
   secure transport have been reviewed.
2. Extend the auth service contract with the agreed production sign-in
   operation, implement current-user lookup and sign-out, and make the UI's
   authenticated state derive from the server session rather than a
   client-selected role.
3. Use an appropriately secured server-managed session (for example,
   `HttpOnly`, `Secure`, and suitable `SameSite` cookies) and define CSRF,
   expiration, renewal, and revocation behavior with the backend.
4. Enforce identity, role, organization, patient-record, and resource-level
   authorization on every server/API request. Client route guards are only a
   usability layer.
5. On sign-out, revoke or invalidate the server session, clear client caches,
   and handle failures explicitly. Do not treat clearing browser storage as
   revocation.
6. Define account/profile fields, role assignment, error and recovery flows,
   and audit requirements with the backend and product owners. Avoid storing
   credentials, access tokens, or sensitive account/session material in
   `localStorage` or `sessionStorage`.

Do not expose demo role switching, synthetic identities, or demo session state
as connected-mode authentication. No production authentication provider or
additional dependency is included in this project change.

## Sprint completion, validation, and limitations

This sprint completes the login-page redesign and the role-based demo
authentication experience described above. Verified functionality includes
entry to all four demo workspaces, route protection, same-tab session
persistence, account profile details, logout, and accessible role-aware
navigation. Existing clinician recording, review, approval, release, and patient
report workflows remain covered by regression tests.

Validation completed for this sprint:

| Check | Result |
|---|---|
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test -- --no-file-parallelism --maxWorkers=1` | Passed; 10 test files, 82 tests |
| `npm run build` | Passed |

Known limitations:

- Manual email/password authentication is not implemented and is deferred to a
  future sprint. The login form is an explicitly labeled preview; its
  credentials are not transmitted, persisted, or validated against an account.
- Demo identities, role selection, route guards, account details, and logout
  are client-side simulation only. They are not security controls or a
  substitute for backend authentication and authorization.
- Demo state persistence is limited to the current tab's `sessionStorage`.
- Connected-mode authentication, server-enforced permissions, session
  revocation, credential recovery, and account lifecycle remain future backend
  integration work as described above.
