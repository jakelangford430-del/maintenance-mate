# Code quality and engineering standards

These rules apply to tenant intake, report lodging, the supplier list, dispatch, the concierge, and sign-in. They are written against the code that is in the repo now. The priority list at the end is the order to pay the debt down. This document does not change runtime behaviour by itself.

## How the code should be organised

The current shape is two god-files plus a static data bundle:

- `app/assets/portal.js` (~140 KB) renders every screen, calls every API, and ranks suppliers in the browser.
- `netlify-site/netlify/edge-functions/auth.js` (~25 KB) is the login page, the session gate, and four APIs inlined.
- `jobs_api.js` and `suppliers_api.js` are the other two domain modules, which is the right idea, pulled off halfway.

Target layout. New work goes here; moves happen in the slices listed below, not as a drive-by rewrite.

```
app/
  intake/            QR page: capture, validation, submit
  portal/
    shell/           nav, session greeting, office switcher
    jobs/            report list and lifecycle sheets
    suppliers/       list, import preview, usage confirmation
    guidance/        concierge steps and the next-step panel
  assets/            tokens.css, global css. No page logic.
netlify-site/netlify/
  edge-functions/auth.js     session gate and routing only
  lib/session.js
  lib/intake.js              token lookup, create report
  lib/jobs.js                today’s jobs_api, minus the public form
  lib/suppliers.js           directory, import, join, opt-out
  lib/dispatch.js            pure matching function + a thin DB wrapper
  lib/scope.js               one helper every query uses
  database/migrations/
```

`dispatch.js` exports a pure function: `(report, candidates) -> {tier, supplier, reasons}`. The database wrapper loads candidates for the session’s agency and passes them in. Ranking that can be unit-tested without Postgres or Netlify.

Module rules:

- One screen or one API concern per file. If a file is doing rendering and SQL, split it.
- No second copy of a trade list, an office list, or a colour. Trades live in one module imported by intake, import, join and dispatch. The 15 labels in `jobs_api.js` and the 22 labels in `suppliers_api.js` are a bug, not two domains.
- Generated data (`jobs_index.js`, `people.js`, `window.PORTAL`) is not a module to import from new code. New reads go through scoped APIs.
- Config that is a product rule (vacate regexes, category order) can live in a checked-in file. Config that is one agency’s targets (`recovery_goal_pct`, office thresholds, `as_of` in `app/config.json`) belongs to that agency’s row.

Names:

- `agency`, `office`, `property`, `report`, `supplier`, `usage` in new tables and functions. Keep `job_flow` as the table name until a migration renames it, and call it a report in the UI.
- Booleans read as facts: `preferred`, `usageConfirmed`, `licenceCurrent`. Not `flag`, `status2`, or `type`.
- Handlers are `getReports`, `createIntake`, `confirmUsage`, `dispatchReport`. The current `A === "propertyme"` style action switch can stay inside `jobs.js` until that module is split, and new actions do not get added to it as one-letter keys.

## Patterns

- The edge function authenticates and calls a function. SQL lives in `lib/`. HTML string templates for a whole product page stop growing inside `auth.js`; the login and intake pages are real documents that call the same APIs.
- A write path is: parse, validate, authorise, change, audit, respond. `job_step` is the audit pattern to copy (who, what, previous value).
- Prefer early returns on bad input, as `jobs_api.js` already does, with a message a property manager can read.
- Shared helpers that already exist and should be reused: `t()` truncating sanitiser, the id regex, Origin check on POST, `esc` for any HTML interpolation, rate-limit `inc()` that fails closed.

## Validation

Validate on the server even if the browser did it too.

| Input | Rule |
|---|---|
| Report description | Required if there is no photo and no voice note. Max 2000 characters, control characters stripped, same as `t()`. |
| Photo | Allow-list MIME, 6 MB, max count. A rejected file is an error in the response, not a `continue`. |
| Voice note | Audio allow-list, size cap, duration cap. Stored in the same blob store with a distinct key prefix. |
| Property token | Looked up server-side. The body cannot set `agency_id` or `property_id`. |
| Trade | Must be in the shared list. |
| Address on the staff form | Required when there is no property id, then confirmed against this office’s properties. |
| CSV | Header row required. Each row: name, trade, area. Reject the row with a line number; save the good rows only after the user confirms the preview. A cell does not set office or agency. |
| Usage confirmation | `supplier` in this agency, `confirmed_by` from the session, `confirmed_at` set by the server, `report_id` optional and must be a report this office can see. |
| Email | Same shape the join form already uses. Magic links go to that address only. |
| Ids | `^[A-Za-z0-9-]{1,64}$` as today, until they are UUIDs. |

Client-side checks exist so the concierge can show “Add a photo or a description” before the round trip. They are not the security boundary.

## Errors

- No empty `catch`. The current `flReload` failure sets a flag and carries on; that is acceptable only if the screen says the live steps could not load, which the PM view already does in one branch. New code shows the failure.
- API errors are `{ error: "<sentence>" }` with a real status: 400 validation, 403 role, 404 not in scope, 409 illegal state transition, 413 file size, 429 rate limit, 503 dependency down. The jobs API already uses this shape. Match it.
- The sentence is the one the UI shows. `throw 0` in `elPost` and `"method"` / `"ids"` as the only error body are not sentences. Fix those when those handlers are touched.
- A public form that hits a honeypot may stay silent. A real person whose photo was dropped may not. Today `/request` skips bad photos and still says “we’ve got it”.
- Database down on a write returns 503 and does not claim success. PIN login already fails closed. Intake and magic-link requests do the same.
- Logs can contain the handler name and the error message. They do not contain description text, emails, tokens, or CSV rows.

## Testing and verification

There is no test runner in the repo. `app/ux.py` is a screenshot script. Add a runner when the first Phase 1 module lands (`node --test` is enough; the site is already `"type": "module"`).

Required automated tests before dispatch or intake is called done:

**Dispatch** (`lib/dispatch.js`, pure):

1. An office-preferred, usage-confirmed tradie who covers the suburb and has a current licence beats a network tradie.
2. Preferred with no usage confirmation is not tier 1 and is not the auto-dispatch result.
3. A CSV row that was never confirmed is not the auto-dispatch result.
4. Another agency’s preferred flag and usage rows are not in the candidate list the wrapper builds. The pure function also ignores a candidate whose `agencyId` does not match when the tier is 1 or 2.
5. Another office in the same agency is tier 2 only when sharing is on and the suburb matches; otherwise it is absent.
6. An expired licence removes the tradie from every tier.
7. Urgency does not override an expired licence or a missing licence. The result is “no match” plus the filter that failed.
8. An opt-out on the channel removes the tradie.
9. Trade labels must be equal under the shared list. “Air conditioning” does not match “Air-con & heating” by accident; the lists get unified so this case is explicit.

**Scope:**

- A PM session `GET`s their office’s reports and receives 404 for another office’s id, including archive, email log, reach log, and photo keys.
- `POST` intake with property A’s token creates a report with A’s agency and office even if the body names somewhere else.
- CSV import stamps the session office. A column called `office` in the file does not move the row.

**Lifecycle:** the legal transitions already encoded in `jobsApi` (`quote_accept` while quoting, `book` not while `awaiting_owner`, undo only of the latest step) get one test each so a split of `jobs_api.js` cannot drop them.

**Browser, when a UI slice ships:** the tenant page on a 390 px viewport can attach a photo, record or attach a voice note, type a description, submit, and see the reference. The concierge blocks submit when description, photo and voice are all empty, and shows the next step after a successful lodge. Sign-in shows the email-sent state and an error state. These are the checks to run on the real page, not a single screenshot.

Lint and format: add ESLint (or the platform equivalent) and Prettier for `app/` and `netlify-site/netlify/`, and run them in CI when CI exists. Until then, a change that touches a JS file does not add a new 2 000-character line. `portal.js` is the baseline to escape, not the style to copy. Python scripts stay `python3` with the same early-return habit as `vacate_rules.py`.

## Security and multi-tenant checks

Every new query takes `agencyId` and, where the row is office-scoped, the caller’s `officeIds`, from the session helper in `lib/scope.js`. Reviewing a PR that interpolates a tenant id from the body is a reason to block it.

- Public routes are an explicit list: magic-link request, magic-link consume, `/r/<token>`, `/join`, emergency static assets. Everything else requires a session. The current `path: "/*"` gate can stay; the allow-list is how exceptions are made, which is already how `/join` and `/request` work.
- Cookies stay `HttpOnly`, `Secure`, `SameSite=Lax`. The value is a session id, not the user’s email and role.
- HTML built from data goes through an escape function. `portal.js` `esc` drops the apostrophe (`[&<>"]`). Any new HTML builder escapes `'`.
- Rate limits: intake per token and per IP, magic link per email and per IP, CSV import per office. Use the increment-before-check pattern. Caps are constants with names, and the comment matches the constant (the PIN code says 15 minutes and uses 5).
- Files: MIME allow-list, size cap, key generated on the server, download checked against scope.
- Secrets stay in Netlify env. `.env.example` documents the real values the code reads (`on` versus `1` is already a footgun).
- Opt-out is checked inside dispatch, not only in the reach POST handler.

A PR that adds an agency-facing query includes the negative test (other office, other agency) or it is not done.

## Supplier rules in code

These are engineering constraints for the features in the project plan, not extra product scope.

- Import, preferred, and usage confirmation are three writes. Import does not insert a `supplier_usage` row. Setting `preferred` does not set `usageConfirmed`.
- Usage confirmation stores `confirmed_by`, `confirmed_at`, and the optional `report_id`. The confirmed-by value is the session user, not a field in the CSV.
- Dispatch tier 1 queries `agency_supplier.preferred` joined to `supplier_usage` for that office, then filters the platform supplier for trade, area, licence expiry, and opt-out.
- Tier 3 queries the platform supplier only. It does not join other agencies’ `agency_supplier` or `supplier_usage` rows.
- The browser renders `result.reason`. It does not re-sort by `completed_in_office` or by the spreadsheet `rank`. Those sorts in `supOpts()` and `findTrade()` are the behaviour to delete when `dispatch.js` replaces them.
- Join-form approval creates or updates a platform supplier and a compliance review. It does not mark any agency’s row preferred. The current approve path writes `supplier_contact_edits` with `edited_by` like `Join form, approved by …`, and `joined()` in `portal.js` sniffs that string. Replace the string sniff with a real status column when that code is moved.

## Prioritised refactoring

Do these in order. Each item is a change that can land on its own. Do not start at the bottom.

1. **Stop the unscoped reads.** Filter archive, vacate, email-log, contacts, opt-out and reach `GET`s by the caller. Make the PM API allow-list actually match `/api/*` (the condition in `auth.js` never does, because `&&` binds tighter than `||`, and the inner `startsWith("/api/")` is unreachable). This is the highest-risk defect in the current deploy.
2. **Fix silent intake failures.** `/request` must tell the tenant when a photo was rejected. Align `PORTAL_PUBLIC_REQUEST` / `PORTAL_PUBLIC_JOIN` with `.env.example`.
3. **One trade list**, used by `jobs_api.js`, `suppliers_api.js`, and `portal.js`. Add a test that every join-form trade is a job trade.
4. **Extract `lib/dispatch.js` as a pure function** and move `matches` / `supOpts` / `findTrade` ranking behind it. Ship the new priority order with the tests above before the UI grows a new picker.
5. **Split `portal.js`.** Suggested cut, in this order: `shell` (nav, `signedIn`, view-as), `jobs` (lifecycle sheets and `R.backlog` / the live `pm()`), `suppliers` (`directory`, `reach`, contact editor), `comms` (drafts). Delete the first `pm()` (the “Good evening” renderer around line 578) in the same change that touches that object; it is overwritten by the second `pm()` and cannot run.
6. **Thin `auth.js`.** Move `archiveApi`, `vacateApi`, `emailLogApi` and `contactsApi` into `lib/`. Leave routing and the session check. Login HTML leaves with the magic-link work.
7. **Session and agency keys** as in `AUTH_AND_AGENCY_LINKING.md`. New tables, backfill one agency, then stop writing new features against `PORTAL_USERS` and the shared PIN.
8. **Retire the static bundle for new screens.** Intake, concierge and the supplier list read APIs only. Leave the old overview on the bundle until Phase 2 so the current agency portal keeps working.
9. **Parameterise client-specific copy and paths.** `build_data.py` absolute `/workspace` paths, the “Platinum” basis strings, `package.json` name `platinum-portal-site`, cookie name `pp_session`. Do this when those files are next edited, not as a sweep that makes the diff unreadable.
10. **Archive offline scripts.** Mark `deep_enrich.py` and `ux.py` as unsupported in their module docstrings when next touched. Do not import them from the app. `deep_enrich.py` depends on `refresh_contacts.py`, which is not in the repo.

## Definition of done for a feature PR

- The change is in the module that owns it, not a new branch in `portal.js` or `auth.js`, unless the PR is one of the extractions above.
- Server validation and the scoped query are present, with the negative test.
- Errors the user can hit have a sentence and a visible state in the UI.
- Lint is clean on the files touched.
- No new secret, tenant export, or agency operating target is committed. `app/data/` stays gitignored.
- The screen was exercised on a phone-width viewport if it is intake, sign-in, concierge, or the supplier list.
