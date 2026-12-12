# Maintenance Mate

A property-maintenance product for Australian real estate agencies. The portal in this repo is a job dashboard per property manager and office: triage and urgency rules, a supplier directory with logged contact (email, SMS, web form, call), MM job references, outgoing-inspection (vacate) rules, and an optional supplier self-join form.

The product direction is a closed loop: a tenant reports an issue from a per-property link or QR code (photo, voice note, or typed), a verified tradie is dispatched without the agency ringing around, and that tradie accepts and prices the job from a link or declines so the next tradie is asked. Staff get a guided desk for lodging a report on someone’s behalf. That scope, and how it sits on the current code, is in `docs/`.

**This public copy contains code and design files only. No sample data, supplier lists, jobs, staff, tenant details or keys are included.** Generated data files (`netlify-site/netlify/lib/jobs_index.js`, `join_index.js`, `people.js`) are empty stubs.

## Docs

| Doc | What it covers |
|---|---|
| [docs/FUNCTIONAL_AUDIT.md](docs/FUNCTIONAL_AUDIT.md) | Every screen, script, API and migration in the repo, and what to keep, refine or archive. |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Phase 1: tenant intake, agency tradie import, confirmed usage, two-tier dispatch, tradie accept/decline with a price, guided concierge. |
| [docs/AUTH_AND_AGENCY_LINKING.md](docs/AUTH_AND_AGENCY_LINKING.md) | Magic-link sign-in, multi-office roles, and how supplier lists stay inside one agency. Replaces the model in `auth.js`. |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Orange-and-blue target palette and how to elevate the current midnight / rose-gold UI. |
| [docs/CODE_QUALITY.md](docs/CODE_QUALITY.md) | Module layout, validation, tests, tenant scoping, and the refactor order. |

## Layout
- `app/` — static portal pages, `assets/portal.js` front end, `build_data.py` (builds `app/data/*` from your job and supplier exports), `config.json` (thresholds and rules)
- `netlify-site/` — Netlify deploy: edge-function auth (`netlify/edge-functions/auth.js`), APIs (`netlify/lib/`), Netlify DB migrations, `sync.sh` to copy the build into `public/`
- `design/` — design tokens and CSS. `design/final/` matches the shipped portal. v1 and v2 are archive. The brief is `docs/DESIGN_SYSTEM.md`.
- `docs/` — audit, plan, auth, design system, engineering standards

## Run it
1. Put your own exports where `app/build_data.py` expects them and run `python3 app/build_data.py`.
2. `cd netlify-site && npm install && sh sync.sh`
3. Copy `.env.example` values into your Netlify site's environment variables (create users with `python3 add_user.py you@example.com`).
4. `npx netlify dev` locally, or `npx netlify deploy --prod`.

## Slice 1 — property link, dispatch, tradie response

Example properties only. No real tenant or supplier details.

```bash
cd netlify-site
npm test
node serve-slice1.mjs
```

Then open:

- http://127.0.0.1:4173/qr — example property links and QR codes
- http://127.0.0.1:4173/p/example-mandurah-oak — tenant report (photo, voice note, typed description, urgency, access notes)
- The confirmation shows the `MM-` reference, the matched verified tradie, and a PropertyMe paste summary
- The tradie link on that response accepts or declines, with a price offer. A decline offers the job to the next verified tradie
- http://127.0.0.1:4173/dev/office?office=office_mandurah then the status page’s **Download job pack** button (office-scoped zip)

Public flags `PORTAL_PUBLIC_JOIN` and `PORTAL_PUBLIC_REQUEST` accept `1`, `true`, or `on`.

Platform retention is a proposal of **5 years** from the job date for photos, voice notes, and compliance evidence. Nothing is deleted automatically. The job pack asks the agency to keep its own copy for **7 years**. That is a recommendation, not a platform guarantee.

Slice 1.1: guided concierge desk, day-one CSV import screen, emergency-contact setup screen, and a streaming archive if packs get large.

## Slice 2 — directory, agency verification, concierge

Synthetic fixtures only. Do not commit a real contractor export.

```bash
cd netlify-site
npm test
node serve-slice1.mjs
```

Then open:

- http://127.0.0.1:4173/desk — four-step concierge desk
- http://127.0.0.1:4173/directory — status badges and “Verify this contractor”
- http://127.0.0.1:4173/import — Julia v1.2.0 or Platinum-style CSV, plus a single-contractor form
- http://127.0.0.1:4173/office — per-office after-hours line and P1 contacts
- http://127.0.0.1:4173/register — public tradesperson registration

Load Julia’s export at runtime (the file stays outside git):

```bash
JULIA_DIRECTORY_FILE=/path/to/contractors.json node scripts/load-directory.mjs
```

Set `DATABASE_URL` to persist on Postgres, or `MM_DATA_FILE` for a local JSON file. Platform auto-dispatch still requires licence and insurance verified. An agency’s “Verify this contractor” action, including Licence checked and Insurance sighted, unlocks that contractor for that agency only.
