# Login and agency linking

Maintenance Mate is multi-tenant. A person signs in as themselves and lands inside one agency. Everything they then see — reports, properties, uploaded tradies, usage history — belongs to that agency, and usually to one office.

The current gate is `netlify-site/netlify/edge-functions/auth.js`. It protects a single portal. This document is the design that replaces it. The running code stays as it is until an implementation change lands.

## What the code does now

Three ways in, all issued as the same cookie (`pp_session`, HMAC-SHA256, 12 hours):

| Mode | Env | Session user | Bound to |
|---|---|---|---|
| Email + password | `PORTAL_USERS` JSON of PBKDF2 hashes, maintained by `netlify-site/add_user.py` | the email | Nothing. Admin if `PORTAL_ADMINS` is unset or lists them. |
| Admin PIN | `PORTAL_PIN_HASH` | the literal `pin` | The whole portal. |
| PM PIN | `PORTAL_PM_PIN_HASH` plus a name picked from `netlify/lib/people.js` | `pm:<name>` | That display name. `people.js` is whoever had a job in the last static build. |

PM HTML is limited to `pm.html` and `directory.html`. API routes are not. The “admin only” response inside the PM branch never runs for `/api/*`, because the `if` is true only for `/`, `/login`, or a non-PM HTML page. Handlers then disagree: job reads are filtered by property-manager name; archive, vacate, email log, contacts, opt-outs and reach logs are not.

There is no agency, no office membership, and no invite. A second agency on this deploy would share the PIN, the data bundle, and the tables.

`acting_as` on `POST /api/jobs` is whatever string the browser sends, when the caller is not a PM session. View-as is `?pm=` plus `localStorage`. Both are presentation tricks. Neither is an access check that will survive a second tenant.

## Options for agency staff

Staff in a suburban agency are not setting up SSO for fun, and they will share a PIN if that is what gets them in before a routine inspection. The comparison below is about that, not about what is fashionable.

| Option | Fit for a non-technical property manager | Multi-office | Why it loses or wins |
|---|---|---|---|
| **Magic link (passwordless email)** | Open the email, tap the link, they are in. No password to forget, no PIN to stick on the monitor. | The link is minted for one person, one agency, and their offices. | **Day-one recommendation.** Work email is the identity. A shared inbox is a bad magic-link address; invites go to the person. |
| Email + password | Familiar. Reset emails and reused passwords are where it fails, and a PM will ask the receptionist to “just log in as me”. | Works if each person has their own user row. The current JSON map does not do that. | Offer later as a fallback for someone whose email filters eat the link. Not the default. |
| Company SSO (Microsoft 365 or Google Workspace) | Excellent when the agency already forces it. A four-person office on a generic inbox will not turn it on. | Strong: the identity provider is the source of “who works here”. | Phase 2 for groups that ask. Do not block Phase 1 on it. Netlify Identity can front Google later; do not hand-roll OAuth. |
| Shared PIN or a posted invite code | Fastest thing in the current build, and the easiest to leak. The name picker means the PIN is not even personal. | A shared secret cannot mean “this office only”. | Retire. A one-time invite code that **starts** a magic link is fine. A code that **is** the session is not. |
| Per-person numeric PIN on top of a signed-in user | Useful on a shared front-desk iPad that is already inside the account. | Only after the user exists. | Optional lock screen later. Not a substitute for login. |

**Recommendation.** Magic-link email is the sign-in. A principal invites each person by name and work email. The invite is the first magic link and it carries the agency, the office, and the role. Sessions last a working day (the current 12 hours is the right order of magnitude) and expire when the person is removed. Keep PBKDF2 passwords as an optional fallback, one user at a time, not a JSON blob in an environment variable. Add Microsoft 365 or Google when an agency asks, against the same user row. Delete the shared PINs in the same change that turns magic links on, so the old door is not left open.

Rate-limit link requests the way PIN attempts already fail closed (`pin_attempts`, increment before the check, database down means “try email later”). Do not reveal whether an email is registered.

## Roles and offices

An **agency** is the tenant. An **office** is a branch inside it (the current product’s Perth / Mandurah / Bunbury / Geraldton split is four offices of one agency, not four agencies). A **membership** is a person at an office with a role.

| Role | Sees | Can |
|---|---|---|
| **Property manager** | Reports, properties and the office tradie list for offices they belong to. | Lodge and progress those reports, confirm usage for those offices, request dispatch. |
| **Office admin** | The same office. | Invite PMs to that office, import and edit that office’s tradie list, mark preferred, and set that office’s after-hours number and P1 emergency contacts. |
| **Principal / director** | Every office in the agency. | All of the above, plus cross-office sharing, agency-wide preferred tradies, and removing a user. |
| **Maintenance Mate support** | Nothing by default. | No standing admin cookie. A support session, if it ever exists, is time-boxed, granted by the principal, and written to the audit log. It is not `PORTAL_ADMINS` left blank. |

A person may belong to two offices (a PM who covers Mandurah and a coastal pocket). They pick an office on arrival when an action is office-specific. A principal does not pick in order to *see*; they pick in order to *act as* an office, and the audit row stores both the principal and the office.

Cross-office **data** does not leak sideways. A Mandurah PM does not see Bunbury’s reports or Bunbury’s usage history. Cross-office **dispatch** is a switch the principal turns on, described in the project plan: tier 2 may use another office’s preferred, usage-confirmed tradie when that tradie covers the suburb. The switch is off until they turn it on.

## Onboarding

1. Principal enters their work email. They receive a magic link.
2. They name the agency and the first office (name, phone, the suburbs it covers). For that office they also answer two emergency questions: whether it has an after-hours phone line (and the number, if yes), and who to notify on a P1 (name, role, phone, email; at least one person if they save a list). Each later office answers these for itself. The answers are not copied across the agency.
3. They add properties: address, suburb, and an optional external id from their trust system. Each property gets a token. The QR and the tenant URL are generated from that token.
4. They import tradies (CSV or form) into that office. Rows start as uploaded. Preferred can be set on import. Usage confirmed cannot.
5. They invite the property managers. Each invite is an email: agency name, office name, role, link. Accepting the link creates the user and the membership. An invite expires and can be revoked.
6. Further offices are added by the principal. Each office gets its own property list, its own QR codes, and its own tradie list.

The tenant never does this. The QR is the whole tenant “login”.

## Session shape

Replace the cookie payload `email|exp|sig` with a server session row:

- `user_id`, `agency_id`, `role`
- `office_ids` the user may access
- `exp`, and a random id in the cookie rather than the email
- cookie flags stay `HttpOnly`, `Secure`, `SameSite=Lax`

The edge function checks the signature and loads the session. Handlers receive `{user, agency, offices, role}` and do not trust `acting_as`, `?pm=`, or an agency id in the body.

`/api/me` returns the person, the agency name, the offices, and the role, so the shell can greet them without a name list in JavaScript.

Signing out deletes the session row. Removing a membership deletes the sessions for that membership. Rotating `SESSION_SECRET` still invalidates every cookie, as it does today.

## How tenant scope is enforced

Every durable row that is an agency’s data carries `agency_id`. Office-scoped rows also carry `office_id`.

| Data | Scope | Who may read |
|---|---|---|
| Property, QR token | Office | Members of that office; principals of the agency. The token itself is a capability for **one** write: create a report on that property. It does not list other properties. |
| Report (`job_flow`), steps, archive, vacate, approval limit, photos, voice notes | Office, copied from the property at create time | Same. A report never moves office because a browser sent a different id. |
| Uploaded tradie, preferred flag | Office, or agency-wide when a principal marks it so | That agency only. |
| Usage confirmation (who, when, optional report id) | The office that confirmed | That agency only. It is not a score other agencies can see. |
| Broader verified supplier (identity, trades, service areas, licence, insurance, opt-out) | Platform | Any agency’s **dispatch** may match against it. The directory UI shows it as “verified network”, without another agency’s notes, prices, or history. |
| Join submission | Platform, until approved | Reviewers for the network. Approving does not attach the tradie to an agency as preferred. |
| Email and reach logs | Office of the report | Members who can see that report. |
| After-hours phone, P1 emergency contacts | Office | Members of that office; principals of the agency. A P1 notification uses only the office on the report. |

Rules the implementation has to meet:

- The agency id comes from the session or, for a QR post, from the property token. Never from the request body or the CSV.
- List endpoints filter in SQL (`WHERE agency_id = $1 AND office_id = ANY($2)`), including the ones that today return every row: archive, vacate, email log, contacts, opt-outs, reach.
- A PM session that asks for another office’s report gets 404, the same as a missing id, so existence does not leak.
- The static files `public/data/portal.js`, `properties.js` and `contacts.js` stop being the database. They are how the current single-tenant build ships a full extract to every browser. Phase 1 reads through the APIs.
- Photos and voice notes are served by `/api/photo` (and a sibling for audio) after the same check. Blob keys are unguessable and still not a substitute for the check.
- The public join form stays public and rate-limited. It writes a submission, not an agency’s preferred list.

Preferred and usage-confirmed are agency data even when the underlying tradie also exists in the verified pool. Dispatch joins them at read time. It does not copy one agency’s confirmation onto the shared row.

## Mapping off `auth.js`

Keep the file as the edge gate. Stop adding features to it.

| Today in `auth.js` | Becomes |
|---|---|
| Password check against `PORTAL_USERS` | Optional fallback against a `user_credential` row. `add_user.py` retires. |
| `PORTAL_PIN_HASH`, `PORTAL_PM_PIN_HASH`, `people.js` name list | Removed when magic links ship. `pin_attempts` stays as the rate-limit table, renamed in a later migration if the name confuses people. |
| Inline login HTML | A real page using the design system, still posted to a small handler. |
| `validSession` HMAC cookie | Cookie id looked up in `app_session`. |
| PM page allow-list | Role allow-list, server-side, for HTML and for `/api/*`. |
| `archiveApi`, `vacateApi`, `emailLogApi`, `contactsApi` inlined in the edge function | Modules next to `jobs_api.js` and `suppliers_api.js`, each taking the session scope. |
| `makeJobs` / `makeSuppliers` | Same split, plus `dispatch.js` and `intake.js`. The edge function routes; it does not contain the SQL. |
| `/request` global form | `/r/<token>` intake. `/request` remains only as a temporary redirect while the old flag is on, then it is removed. |
| `/join` | Unchanged in spirit: public, tokenised, consented, reviewed. |
| `PORTAL_PUBLIC_JOIN` / `PORTAL_PUBLIC_REQUEST` checked against `"on"` while `.env.example` says `1` | One boolean convention, documented in the example file, before the flags are relied on. |

Suggested tables (names can change; the keys should not):

- `agency`, `office` (after-hours phone on the office, not the agency)
- `office_emergency_contact` (office, name, role, phone, email)
- `app_user`, `membership (user, office, role)`, `invite`
- `app_session`
- `property` with `public_token`
- `supplier` (platform identity: name, trades, areas, compliance)
- `agency_supplier` (agency, office nullable, supplier, preferred, source `upload` or `manual`)
- `supplier_usage` (agency, office, supplier, confirmed_by, confirmed_at, report_id nullable, note)
- existing `job_flow` gains `agency_id`, `office_id`, `property_id`, intake channel, voice-note key

`supplier_contact_edits` can keep its append-only habit as the history of edits to `agency_supplier`, with the agency id on the row. A free-text supplier name must stop being the only key: two agencies will both have a “Smith Plumbing”.

## Rollout without breaking the current portal

The current deploy is one agency in all but name. Sequence:

1. Add tables and a session loader. Keep accepting `pp_session` for existing users.
2. Backfill one agency and one membership per current password user and per `people.js` name. Map the four offices from `app/config.json`.
3. Turn on magic-link invites for that agency. Confirm a PM sees only their office’s jobs through the API.
4. Switch reads off the static bundle.
5. Remove the shared PINs and the name picker in the same release, and say so in the release note the office actually reads.

Until step 5, do not advertise the site as multi-agency. A second tenant on the PIN build would see the first tenant’s data.

## Checks before this is called done

- A PM cookie cannot `GET` another office’s archive, email log, reach log, or photo.
- A CSV of tradies imported by office A is invisible to office B in the same agency, and to every other agency.
- A usage confirmation stored by office A changes dispatch for office A only, unless cross-office sharing is on and the tradie covers the suburb.
- A property token for office A cannot create a report on office B’s property.
- An expired or revoked invite cannot mint a session.
- With `PORTAL_ADMINS` unset, a password user is not silently an admin of every agency. That default dies with the JSON user map.
