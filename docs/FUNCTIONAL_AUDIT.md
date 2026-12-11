# Functional audit

Audit of the public Maintenance Mate repository as it stands. This is a code-and-design snapshot: generated job and supplier data is gitignored, and the Netlify data stubs are empty. Nothing here was exercised against a live agency database.

The product today is a **single-agency maintenance recovery portal**. It triages an imported backlog, drafts supplier and owner messages for a person to copy, and keeps portal-side job steps in Postgres. The closed loop this product is being built toward — a per-property tenant link, and automatic dispatch to a verified tradie with no manual outreach — is only partly sketched.

## How the repo is laid out

| Path | Role |
|---|---|
| `app/*.html` | Static portal shells. Each page is a `<main>` plus `assets/portal.js`. |
| `app/assets/portal.js` | The whole front end. About 140 KB, ~700 lines, most features packed onto single lines. |
| `app/assets/app.css`, `portal.css`, `system.css` | Portal styles. `app.css` matches `design/final/app.css`. |
| `app/assets/tokens.css`, `tokens.json` | Shipped palette. Identical to `design/final/`. Midnight and rose gold, not the orange-and-blue target in `DESIGN_SYSTEM.md`. |
| `app/config.json` | Vacate rules, property categories, office map, recovery thresholds. Committed. |
| `app/build_data.py`, `mm_refs.py`, `vacate_rules.py` | Offline build from spreadsheets into `app/data/*` (gitignored). |
| `app/suppliers/make_outreach.py`, `deep_enrich.py` | Offline supplier outreach and web enrichment. |
| `app/ux.py` | One-off Playwright tap script against `127.0.0.1:8765`. |
| `netlify-site/netlify/edge-functions/auth.js` | Auth gate **and** every API. Runs on `/*`. |
| `netlify-site/netlify/lib/jobs_api.js` | Job lifecycle, photos, public `/request` form. |
| `netlify-site/netlify/lib/suppliers_api.js` | Public `/join` form, review, opt-outs, reach log. |
| `netlify-site/netlify/lib/jobs_index.js`, `join_index.js`, `people.js` | Generated indexes. Empty or sample in this public copy. |
| `netlify-site/netlify/database/migrations/` | Seven Postgres migrations. No agency or office keys. |
| `netlify-site/sync.sh`, `gen_index.cjs`, `add_user.py` | Copy `app/` into `public/`, rebuild indexes, hash a password into `PORTAL_USERS`. |
| `design/`, `design/v2/`, `design/final/` | Three design generations. Screen HTML and renders named in the READMEs are not in the repo. |

`netlify.toml` publishes `public/`, sends every path through the `auth` edge function, and sets `Cache-Control: private, no-store`. There is no `netlify/functions/` directory. APIs are branches inside the edge function.

## Screens

HTML files do not contain the UI. `portal.js` reads `body[data-page]` and fills `<main>`.

| File | `data-page` | Who can open it | What it actually renders |
|---|---|---|---|
| `app/index.html` | — | Redirects to `backlog.html`. | — |
| `app/director.html` | `director` | Password or admin-PIN session. | Overview: open jobs, lodgements, urgent closures, office status, “New job”. |
| `app/backlog.html` | `backlog` | Admin session. | Filterable job list, bulk archive, vacate moves, “find a trade”. |
| `app/pm.html` | `pm` | PM session, or an admin using View as. | **The second `pm()` in `portal.js` (around line 624).** Tiles for open / overdue / urgent / needs-a-trade, stage chips, office shared queue, lifecycle actions. |
| `app/properties.html` | `properties` | Admin session. Needs `data/properties.js`. | Properties ranked by how often they have needed maintenance. |
| `app/directory.html` | `directory` | Admin and PM sessions. | Preferred list, suggested list, and the “Matt” shortlist, filtered by the four hardcoded offices. |
| `app/comms.html` | `comms` | Admin session. | Supplier, tenant and owner draft queues. Approving a draft changes the button label. Nothing is sent. |
| `app/reach.html` | `reach` | Linked from the directory for admins. Hidden from the PM nav. | Join-form review, opt-outs, reach coverage by office. |

`portal.js` defines `pm()` twice inside the same object (about lines 578 and 624). In JavaScript the later key wins, so the earlier “Good evening, your portfolio…” screen is dead. The design notes still describe that dead screen.

There is no tenant-intake page in `app/`. The public repair form is HTML returned by `jobs_api.js` at `/request`. The supplier join form is HTML returned by `suppliers_api.js` at `/join`. The sign-in page is HTML returned by `auth.js`.

## What a property manager can do today

These behaviours are implemented in `portal.js` against `/api/*` and the generated `window.PORTAL` bundle.

**Working, as designed for one agency**

- Sign in (see Auth below) and land on an overview or a PM workspace.
- Read an imported backlog with triage P1–P4, overdue, office, and supplier.
- Run a portal-side lifecycle on a job: take, assign, triage, request up to three quotes, record a quote, accept it, owner decision, book, complete with photos, invoice, “send to PropertyMe”. Steps are stored in `job_flow` / `job_step` and can be undone one step. Tapi is never written.
- Archive a job with a reason, or park it on the outgoing (vacate) report. Rules live in `app/config.json` `vacate` and are applied by `app/vacate_rules.py` at build time, with per-job overrides in `job_vacate`.
- Draft a chaser or work order and copy it. The copy kit logs `prepared` / `sent` / `not_sent` to `email_log` and `supplier_reach_log`. The portal does not send mail or SMS.
- Pick a contractor from three overlapping lists: previously booked (`find_trade.preferred`), not-yet-used directory rows (`find_trade.suggested`), and an optional spreadsheet shortlist (`matt.batches`). Join-form approvals are merged in by `joined()` if the contact edit was stamped `Join form, approved by …`.
- Correct a supplier phone, email, website or address. Edits append to `supplier_contact_edits`.
- Lodge a job on behalf of a tenant from “New job”, with address, description, hints (water, power, gas, security) and up to six photos. Routing uses the generated address index.
- Set an owner-approval dollar limit per normalised address (`approval_limit`).

**Not working in this public copy, because the inputs are absent**

- `app/data/portal.js`, `properties.js` and `contacts.js` are gitignored. Pages that expect `window.PORTAL` throw before they render until `build_data.py` has been run against spreadsheets that are not in the repo.
- `build_data.py` reads `/workspace/tapi/*.xlsx` and `/workspace/property-*-all-areas.csv`. Those paths are not in this repository.
- `deep_enrich.py` `exec`s a section of `app/suppliers/refresh_contacts.py`, which is not in the repository, so the script cannot run as committed.
- Design render scripts (`design/final/render.py` and the v1/v2 equivalents) open HTML screens (`director.html`, `pm-workspace.html`, `suppliers-database.html`, …) that are not in the repository.

**Deliberately unfinished**

- “Approve draft” writes a note: sending is not connected (`openM` in `portal.js`).
- “Send to PropertyMe” asks the PM to copy a text block into PropertyMe. There is no PropertyMe API.
- The public repair form tells the tenant the request “does not email anyone automatically”.

## Public tenant form (`/request`)

Implemented in `makeJobs().requestPage` inside `netlify-site/netlify/lib/jobs_api.js`. Served only when `PORTAL_PUBLIC_REQUEST === "on"`.

What it does:

- One global form. The tenant types the address, their name, a phone or email, and a description. Optional hints and up to three photos.
- Photos go to the Netlify Blobs store `job-photos` under `intake/<uuid>`. Staff completion photos use `jobs/<id>/`.
- The address is matched by `route()` against `jobs_index.js` (`ADDR`, then suburb). A hit assigns the job to a property manager or an office shared queue. A miss leaves `pm` and `office` null.
- Creates a native job `MM-1xxx` with `origin: "tenant_form"`.
- Honeypot field, 5 posts per IP per hour, 60 posts globally per hour. A database error fails closed.
- Emergency copy on the page: 000, ATCO Gas 13 13 52, Western Power 13 13 51.

What it does not do:

- No per-property link or QR code. The property and agency are not pre-bound.
- No voice note.
- A photo that is the wrong type or over 6 MB is skipped with `continue`. The job is still saved and the thank-you page does not say the photo was dropped.
- `.env.example` says set the flag to `1`. The code checks for the string `on`. Following the example leaves the form switched off.

## Supplier matching today

There is no dispatch engine. Matching is a build-time join plus a picker in the browser.

`app/build_data.py` builds two lists:

- **Preferred.** Businesses that appear on a booked job in the import, grouped by office and by a trade guessed from the business name. Sorted alphabetically. History (work order, title, suburb, date) is embedded in the generated bundle, capped at 40 rows per name.
- **Suggested.** Rows from contractor CSVs whose normalised name is not in the “already used” set. The script’s own basis text says licence, insurance and rates have not been checked.

`portal.js` `matches()` / `supOpts()` then show, in the picker:

1. The optional spreadsheet shortlist for that work order, re-sorted by “how easy to reach”.
2. Preferred names for that office and trade, busiest first.
3. Up to eight suggested names, plus join-form approvals whose trade and office strings happen to overlap.

The PM still chooses someone and copies a draft. Quote requests are limited to three names. Opt-outs are enforced only when a reach event is posted (`supplier_optouts`).

Two trade vocabularies do not match. Job triage uses the 15 labels in `jobs_api.js` (`Air-con & heating`, `Glass & windows`, `Garden & trees`, …). The join form uses the 22 labels in `suppliers_api.js` (`Air conditioning`, `Glass & glazing`, `Gardening & lawns`, `Pools`, …). A supplier who ticks “Pools” will not match a job triaged as anything in the job list.

Offices are the four strings `Perth`, `Mandurah`, `Bunbury`, `Geraldton`, repeated in `app/config.json`, `suppliers_api.js`, and the reach page.

Nothing in the schema records:

- an agency uploading its own list,
- a separate “preferred” flag distinct from “name appeared on an old job”,
- a staff confirmation that the agency has actually used this tradie, with a date and a job link,
- a dispatch decision with a reason.

The preferred history is the closest thing to a usage signal, and it is an import artefact for one portfolio, shipped inside a static JavaScript file.

## Auth, as built

`netlify-site/netlify/edge-functions/auth.js` does all of the following on every request:

- Rejects the site with 503 if `SESSION_SECRET` or `PORTAL_USERS` is missing.
- Password login: email looked up in the `PORTAL_USERS` JSON env var, PBKDF2-SHA256, 210 000 iterations (`add_user.py`).
- Admin PIN login against `PORTAL_PIN_HASH`, and PM login: pick a name from `people.js`, then one shared `PORTAL_PM_PIN_HASH`.
- Session cookie `pp_session` (HMAC-SHA256, 12 hours, `HttpOnly`, `Secure`, `SameSite=Lax`).
- PIN attempts increment `pin_attempts` before the PIN is checked. Over the limit, the PIN is not verified. A database error fails closed for PIN only. The enforced bucket is **5 minutes** (`WINDOW_MS`). The comment above it, and the migration comment, still say 15 minutes.
- PM sessions may open only `/pm.html` (forced to their own `?pm=` name) and `/directory.html`. Other HTML redirects to their workspace.

Gaps that matter before any second agency is added:

- The shared PM PIN plus a name the person picks is not an identity. Anyone with the PIN can sign in as any name in `people.js`.
- If `PORTAL_ADMINS` is unset, every password user is an admin (`/api/me`).
- The PM API block is dead code. The condition is `path === "/" || path === "/login" || (path.endsWith(".html") && path not in PM_PAGES)` because `&&` binds tighter than `||`. `/api/...` never enters that branch, so the inner “admin only” response never runs. PM sessions reach the API handlers.
- Those handlers are uneven. `jobs` filters with `canSee` / `canAct`. Archive, vacate, email-log, contacts, opt-outs and reach **GET** handlers return every row. Contact **POST** accepts any supplier name from any signed-in user. `acting_as` on job posts is a client-supplied string when the caller is an admin.
- When data is built, `sync.sh` copies the full `portal.js` data bundle into `public/data/`. Every signed-in user who can load a page downloads every job and address. Scoping in the API does not scope the bundle.
- There is no agency id, no office membership, and no invite. `people.js` is regenerated from whoever has a job in the build.

The replacement is specified in `AUTH_AND_AGENCY_LINKING.md`.

## APIs

All of these are paths inside `auth.js`, not separate functions.

| Path | Methods | Behaviour |
|---|---|---|
| `/login` | POST | Password, admin PIN, or PM name + shared PIN. Sets `pp_session`. |
| `/logout` | any | Clears the cookie. |
| `/api/me` | GET | `{admin, via, person}`. |
| `/api/jobs` | GET, POST | Lifecycle. Actions: `create`, `limit`, `undo`, `take`, `assign`, `triage`, `quotes_request`, `quote_record`, `quote_accept`, `owner`, `book`, `complete`, `invoice`, `propertyme`. |
| `/api/photo` | GET, POST | Blobs store `job-photos`. JPEG, PNG, WebP, HEIC, HEIF. 6 MB. |
| `/api/archive` | GET, POST | Archive or restore. Reasons are a fixed list. |
| `/api/vacate` | GET, POST | Per-job `vacate` or `active` override. |
| `/api/email-log` | GET, POST | Copy / open / mark events. Limit 5000 on read. |
| `/api/contacts` | GET, POST | Append-only supplier contact edits. |
| `/api/join-review` | GET, POST | Admin. Approve writes contact edits stamped `Join form, approved by <who>`. |
| `/api/optouts` | GET, POST | Read: any session. Write: admin. |
| `/api/reach` | GET, POST | Contact log. Write is blocked when the supplier has opted out of that channel. |
| `/request` | GET, POST | Public tenant form. Flag `PORTAL_PUBLIC_REQUEST=on`. |
| `/join` | GET, POST | Public supplier join. Flag `PORTAL_PUBLIC_JOIN=on`. Token `?s=` prefills from `join_index.js`. Untokenised posts are allowed and stored under the business name. |

POST bodies check `Origin` and `Content-Type: application/json` (forms use `formData`). Job and archive ids must match `^[A-Za-z0-9-]{1,64}$`. That validation is local and worth keeping.

## Database

Migrations under `netlify-site/netlify/database/migrations/`. No `agency_id` or `office_id` on any table. Supplier identity is a free-text name.

| Migration | Tables | Notes |
|---|---|---|
| `20261022220000_create_pin_attempts.sql` | `pin_attempts` | Counters for PIN and, reused, for form rate limits. Comment says 15-minute buckets; the code uses 5-minute buckets for PIN and 60-minute buckets for public forms. |
| `20261023220000_create_job_archive.sql` | `job_archive` | One row per job. Restore keeps the row. |
| `20261025000000_create_job_vacate.sql` | `job_vacate` | `vacate` or `active`. |
| `20261025140000_create_email_log.sql` | `email_log` | Draft activity. The portal does not send. |
| `20261026000000_create_job_lifecycle.sql` | `job_flow`, `job_step`, `approval_limit` | The durable job model. Quotes are a JSON string. `source` is `native` or `tapi`. |
| `20261026220000_create_supplier_contact_edits.sql` | `supplier_contact_edits` | Append-only. Latest row per `(supplier, field)` wins. Field check list is the real supplier schema. |
| `20261026230000_create_supplier_join_optout_reach.sql` | `supplier_join_submissions`, `supplier_optouts`, `supplier_reach_log` | Join consent text is stored with the row. Reach events are `prepared`, `sent`, `not_sent`. |

`job_flow` is the right place to hang a future maintenance report. It is missing tenant-intake fields the new flow needs (voice-note key, intake channel, property token, urgency chosen by the tenant) and it has no tenant scope.

## Scripts and generated files

| Script | Keep? | Why |
|---|---|---|
| `app/vacate_rules.py` | Keep | Small, tested by use from `build_data.py`, rules live in config. Same rules should run on a live intake, not only at build time. |
| `app/mm_refs.py` | Keep for imports | Stable `MM-10001+` ids for imported work orders. Native jobs use `MM-1001`–`MM-9999` from `nextWo()` so the ranges do not collide. |
| `app/build_data.py` | Refine, then retire as the runtime | Useful as a one-off importer for an agency that already has a spreadsheet export. It cannot be the live supplier directory or the dispatch index. It also hardcodes one client’s file paths and the word “Platinum” in user-facing basis text. |
| `netlify-site/sync.sh`, `gen_index.cjs` | Refine | Fine for a single-tenant static build. A multi-agency app cannot ship every job in `public/data/portal.js`. |
| `netlify-site/add_user.py` | Retire with the JSON user map | Replaced by invites in the auth plan. |
| `app/suppliers/make_outreach.py` | Archive as a campaign tool | Builds join links and CSV drafts. It sends nothing. It is not dispatch. |
| `app/suppliers/deep_enrich.py` | Cut from the product path | Scrapes search pages and the ABR, `exec`s a missing file, and writes guessed contacts with `verify: "needs the owner"`. That is the opposite of a verified supplier record. |
| `app/ux.py` | Archive | Manual screenshot script, not a test suite. No assertions are checked in. |

## Design folders

| Folder | What is actually in git | Status |
|---|---|---|
| `design/` | `tokens.css`, `tokens.json`, `components.css`, `render.py`, `README.md` | v1, navy and brass. README names screens and `gen.py` that are not here. Treat as archive. |
| `design/v2/` | Tokens, `app.css`, five palettes A–E, render scripts, `README.md` | Archive. Palette A is “Navy & Champagne”. |
| `design/final/` | `tokens.css`, `tokens.json`, `app.css`, `render.py`, `README.md` | README calls this the build reference. The CSS is Palette D, midnight `#171927` and rose gold `#D4A491`, type Cormorant Garamond and Inter. Screen HTML, `suppliers-data.json` and `share/` renders are not in the repo. `app/assets/tokens.*` and `app/assets/app.css` are copies of these files. |

The orange-and-blue palette (navy `#0F1B3D`, orange `#FF6B3D`, Bricolage Grotesque, Manrope, JetBrains Mono) is the target in `DESIGN_SYSTEM.md`. It is not in any token file yet. This audit does not recolour the running CSS.

## Verdict by area

### Working (keep, and build on)

- Portal-side job lifecycle and the “never write back to the source system” rule.
- Photo blob storage, with a size and type allow-list.
- Address `route()` as a fallback when a report arrives without a property token.
- Vacate classification (`config.json` + `vacate_rules.py`) for the outgoing report.
- Append-only contact edits, opt-outs, and the reach log. Opt-out must stay in the dispatch path.
- PIN-style rate limiting that fails closed. Reuse the pattern for intake and magic-link requests; do not reuse the shared PIN.
- Emergency guidance on the public form.
- The habit that a draft is not a send. Automated dispatch later has to be an explicit send, with its own log, not a relabelled copy button.

### Redundant or overlapping

- Three supplier sources in the picker (preferred import, suggested CSV, spreadsheet shortlist, plus join-form edits) and two trade lists.
- Two `pm()` renderers; the first is unreachable.
- Design v1, v2 and final, plus a second copy of the final CSS inside `app/assets/`.
- Comms “approve” and lifecycle “approve draft” both pretend to approve and then say sending is not connected.
- `email_log` and `supplier_reach_log` record the same human gesture in two tables.
- Office names and trade names copied in Python, SQL-adjacent JS, and the browser.

### Refine

- `/request` becomes the per-property intake in `PROJECT_PLAN.md`: token or QR, photo, voice note, typed description, property already bound.
- `find_trade` / `matches()` / `supOpts()` become a server-side dispatch function with the priority in the project plan. The browser renders the result; it does not choose the ranking.
- `supplier_contact_edits` becomes a real supplier row keyed by agency, with preferred and usage-confirmed as their own fields. Free-text name as the primary key will collide across agencies.
- `auth.js` splits into a session gate and domain modules. The static `window.PORTAL` bundle stops carrying other people’s jobs.
- `app/config.json` splits into product rules (vacate, categories) and per-agency settings (offices, recovery targets). The recovery goal, office thresholds and `as_of` date in the committed file are one portfolio’s operating numbers.
- Public flags: one convention. The example env file and the code disagree (`1` versus `on`).
- Trade labels: one list, used by intake triage, the join form, CSV import and dispatch.
- PM GET handlers filter by the caller’s office. The unreachable “admin only” branch should become a real allow-list.

### Cut or archive

- Shared admin PIN and shared PM PIN, and the “who are you?” name list, once invite login exists. Until then they remain the only way into the current deploy; do not remove them in a docs-only change.
- `deep_enrich.py` as a way to fill the supplier database.
- `ux.py` as evidence the UI works. Replace with the checks in `CODE_QUALITY.md`.
- Design v1 and v2 as build references. Leave the files in place so the palette history stays reviewable; the READMEs now point at `docs/DESIGN_SYSTEM.md`.
- Client-side “View as” (`?pm=` and `localStorage`) as an access control. A principal reviewing another office is a server-side role, with the actor recorded.
- Hardcoded client name in the directory lede (“booked with Platinum before”) and in `build_data.py` basis strings. The public supplier form already says “Example Property Co”.

## Public-repo hygiene

No secrets, staff lists, tenant details or supplier extracts are in this commit. `.gitignore` excludes `app/data/`, `app/outreach/`, `exports/`, `*.csv`, `*.xlsx`, `.env` and `netlify-site/public/`. `.env.example` has empty placeholders. `people.js` is one sample row. That part is in good shape.

Still visible, and worth cleaning when the next code change touches them:

- `app/config.json` publishes one agency’s office map (`Perth metro`, `Mandurah/Peel`, `Bunbury/South West`, `Geraldton/Mid West`), a 70% recovery goal, and benchmark formulas tied to a dated import (`as_of` 2026-10-22). Not personal data. It is still internal operating material in a public file.
- `app/build_data.py`, `portal.js` and the directory copy name the original single-agency client and absolute `/workspace/...` paths.
- `netlify-site/package.json` is still named `platinum-portal-site`. The session cookie is `pp_session`.
- `design/final/README.md` previously pointed at internal analysis files and included sample licence numbers and a worked supplier example. That handoff has been replaced; do not paste those details back.
- `deep_enrich.py` documents live search URLs and how guessed contacts were stored. Leave it archived, not as setup instructions for a new agency.

## Gap against the closed loop

| Promise | In the repo today |
|---|---|
| Unique link or QR per property, property and agency already bound | Not built. One global form, tenant types the address, fuzzy match against a generated index. |
| Photo, voice note, or typed description | Typed description and optional photos. No voice. Bad photos fail silently. |
| Agency uploads its tradie list on day one | Not built. Lists enter through offline Python and a spreadsheet the PM never sees. |
| Preferred, plus a confirmed “we have used them” record with date and job | “Preferred” means “name was on an imported booked job”, baked into a static file. No confirmation action. |
| Dispatch prefers that agency’s verified tradies, then a broader verified pool, filtered by trade, suburb, licence and urgency | A human picks from a shortlist. Licence status exists only on the optional spreadsheet shortlist. Urgency does not change matching. Nothing is dispatched. |
| Staff are guided step by step, including lodging a job for someone else | “New job” and the lifecycle sheets exist for people who already know the portal. Missing fields are a JSON error string. There is no guided concierge. |
| A user is bound to their agency and office | Shared PIN, a name list, and a JSON password map. No agency table. |

Those six rows are the Phase 1 scope in `PROJECT_PLAN.md`.
