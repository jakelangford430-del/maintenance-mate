# Project plan

Maintenance Mate is a property-maintenance product for Australian real estate agencies. The agency should not chase tradies, and the tenant should not download an app.

## The loop Phase 1 has to close

1. **Tenant intake.** A person at the property opens a link or a QR code that already belongs to that property and that agency. They report the issue in seconds with a photo, a voice note, or a typed description.
2. **Verified-supplier dispatch, then a yes or no from the tradie.** The service matches trade, suburb, urgency and compliance, and sends the job to the right verified tradie. That tradie accepts and offers a price, or declines, from a link. A decline goes to the next eligible tradie on its own. The agency does no manual outreach.
3. **A guided desk for agency staff.** A property manager who is not technical can lodge a report for a tenant or an owner, see what is missing, and read a plain next step after they submit.

Phase 1 is those three together. Intake without dispatch leaves the agency ringing around. Dispatch without a per-property link leaves tenants on the phone. Either one without the guided desk leaves the property manager staring at a form.

Later phases extend the recovery portal that already exists (backlog, outgoing report, owner approval, invoices). They do not come first.

## Who it is for

- **Tenant or occupant.** Has a phone, often mid-repair, often does not want to type. The page must work in a mobile browser. No account.
- **Property manager.** Runs a rent roll in one office. Lives in email and the trust system (PropertyMe is the one the current portal already copies into). Will use this if it is obvious, and will go back to the phone if it asks them to learn a dashboard.
- **Office admin.** Keeps the tradie list and the property list up to date.
- **Principal or director.** More than one office. Needs each office’s work kept separate, and a way to see across them.
- **Tradie.** Receives a clear job with the photo or voice note, the suburb, how urgent it is, and the access notes, and answers from a link: accept and offer a price, or decline. Joining the wider directory is optional and always reviewed.

Language in the product stays in that vocabulary: property, office, tenant, owner, tradie, work order, outgoing inspection. Avoid “ticket”, “workspace”, and “automation”.

## Phase 1 — Intake, dispatch, guidance

### 1. Tenant intake (build this first)

Replace the single `/request` form in `netlify-site/netlify/lib/jobs_api.js`.

- Each property has an unguessable token. The printed QR and the link the agency sends both open `/r/<token>`.
- The page shows the agency and the property address and asks the tenant to confirm they are there. They do not type the address, and they do not see any other property.
- Three ways to describe the issue, any combination:
  - **Photo.** Camera or library. At least the types already allowed (JPEG, PNG, WebP, HEIC), 6 MB, stored in the existing `job-photos` blob store.
  - **Voice note.** Record in the browser. Store the audio next to photos. A written summary can be added later; the recording itself is the report, so a tenant who struggles to type is not blocked on a transcript.
  - **Typed description.** Short, with “where in the property?” as it works today.
- **Access notes.** One field for how to get in: gate code, pets, parking, best time to call, anything the tradie would otherwise discover on the doorstep. Optional for the tenant. The same field is on the concierge desk.
- Urgency in plain words (for example “water is coming in now”, “we can wait”, “when you can”), mapped to the existing P1–P4 triage. Keyword rules in `app/config.json` `property_categories` and `vacate` still run, and a person can correct them.
- Safety copy stays on the page: 000, gas, power, burst water. Urgent choices do not hide that.
- The thank-you page shows the `MM-` reference and one sentence on what happens next. If a photo or recording failed, the page says so and lets them retry before they leave.
- Staff can still lodge a report without a token. That path is the concierge flow below, not a second public form.

The current `route()` address matcher remains the fallback for a report that arrives with a typed address and no token. It is not the front door.

### 2. Supplier list, from the agency’s first day

Agencies already have a tradie list in a spreadsheet or in someone’s head. Phase 1 lets them bring it in before the first tenant report, scoped to their agency and office (see `AUTH_AND_AGENCY_LINKING.md`).

**Upload.** CSV, or a simple “add a tradie” form. Required to save a row: business name, trade (from the one shared trade list), and a suburb or region they cover. Phone, email, ABN and insurance are asked for and may be empty. The importer shows row errors (“row 14 has no trade”) and saves the valid rows. A file never chooses which agency it belongs to; the signed-in office does.

**Two different facts, stored separately.**

| Fact | Who sets it | What it means |
|---|---|---|
| **Preferred** | The agency, per office (or agency-wide if a principal says so) | “We want this tradie used for this trade.” An upload can mark preferred. Preferred on its own is a claim. |
| **Usage confirmed** | A named staff member, with a date, and a job link when there is one | “We have actually used them.” Confirming is a deliberate action. Uploading a spreadsheet does not confirm usage. A name that merely appeared on an old import does not confirm usage either. |

The existing preferred list from `build_data.py` can be offered as an importer for an agency that already has history: each historic completed job becomes a usage confirmation **only after** someone at that agency accepts the import. Until they accept, the rows sit as “uploaded, not confirmed”.

**Compliance is a third fact.** Licence and insurance are verified by the product (register check, or a document a reviewer accepts), with an expiry. The agency cannot tick “licence current” on their own CSV and have dispatch treat it as verified. The join form in `suppliers_api.js` stays as one way a tradie offers their details into the **broader** pool; an admin still approves before the row is verified.

**Opt-out stays absolute.** `supplier_optouts` already blocks a reach event. Dispatch must refuse to contact an opted-out tradie on that channel.

### 3. Dispatch order

One server-side function decides. The browser does not sort the winner. For a report that already has a trade, a suburb, and an urgency:

1. **This office’s preferred tradies with usage confirmed**, who cover the suburb, whose licence and insurance are current, and who have not opted out. If several match, prefer the one confirmed on a job of this trade most recently, then the one the office marked preferred first.
2. **This agency’s other offices**, only when the principal has turned on cross-office sharing **and** the tradie covers this suburb, with the same preferred + usage-confirmed + compliance rules.
3. **The broader verified pool.** Trade, service area, current compliance, opt-out, and whether the urgency is one they take. This pool is not another agency’s private list. Other agencies’ uploads, preferred flags and usage history are invisible here.
4. **No match.** Dispatch does not guess and does not send. The concierge tells the property manager there is no verified tradie, and which filter failed (trade, suburb, licence, or no one preferred yet).

Urgency changes the wording and the time expectation. It does not skip the licence check. A burst pipe with no compliant plumber returns “no verified plumber covers this suburb”, plus the emergency numbers, not a random name from the CSV.

A row that was only uploaded, or only marked preferred, is visible to that agency as “on your list, usage not confirmed”. It is not auto-dispatched. The property manager can confirm usage (if they have genuinely used them) or leave the job unmatched.

Every offer writes a record: report, tradie, tier, filters that passed, and when it was sent. The tradie’s answer is stored on that same record. The current reach log (`prepared` / `sent` / `not_sent`) remains the human audit trail for anything the product did not send itself.

### 4. Tradie accept, decline, and price

This sits in the Phase 1 loop, immediately after the two-tier match. It is not a later quotes project.

The two tiers are the ones above: this agency’s preferred and usage-confirmed tradies first, then the broader verified pool. (Cross-office sharing, when a principal has turned it on, stays inside the first tier.)

- The matched tradie gets a single response link by SMS or email. The page shows the photo, the voice note, the suburb, the urgency, and the access notes. No account.
- Two actions. **Accept** asks for a price. **Decline** asks for nothing else.
- The agency sees that status on the job: offered, accepted, or declined, and the price when there is one.
- A decline dispatches the same job to the next eligible tradie in that two-tier order, and the job shows who declined and who it went to.
- Asking stops when a tradie accepts, when the list runs out, or when three tradies have been asked. Three is the default, carried over from the current “up to three quotes” rule in `jobs_api.js`. It is not a hard block: the property manager can send the job to a fourth. The screen says how many have been asked.
- An accept with a price ends the fallback. Owner approval above the office limit stays a later step; the price is still visible on the job straight away.

The link is a capability for that one offer. It cannot open another agency’s jobs, and a declined tradie cannot accept after the job has moved on.

### 5. Guided concierge for agency staff

This is the screen a property manager uses when the tenant rang the office, or the owner dropped in, or a report arrived missing a photo.

The flow is a short sequence, one job at a time:

1. **Who is it for?** Tenant or owner, and which property. Search this office’s properties. If they paste an address, confirm the match before saving. Never silently attach the report to the wrong property.
2. **What’s wrong?** Same three inputs as the tenant page: photo, voice note, typed. If they have none of the three, stop and ask. A report with no description is not lodged.
3. **How urgent, and what trade?** Show the suggested triage and trade, in words, and let them change it. Explain P1 in the same language as the safety banner.
4. **What’s missing?** A single list: photo, urgency, property, tenancy contact, and the access-notes field when it is blank. Each missing item is a prompt, not a red error dumped from JSON. Access notes are a real field (gate code, pets, entry, best time to call, parking), shared with the tenant page, and they travel with the offer.
5. **Who will do it?** Show the dispatch result in the order above: “Your plumber, used on 12 March” or “No one on your list covers this suburb — here is a verified plumber who does” or “No verified match”. The PM does not open a directory and hunt unless they choose to override.
6. **After submit.** One next step, in a sentence. Examples: “Offered to Parkes Plumbing. Waiting for them to accept and send a price.” “Parkes Plumbing declined. Offered to the next plumber.” “Parkes Plumbing accepted at $180.” “Saved as a draft. Add a photo, then it can be sent.” “Parked for the outgoing inspection. It will not be dispatched.”

Lodging on behalf of someone records the staff member as the actor and the tenant or owner as the contact. That split already exists in spirit (`created_by` versus `tenant_name` on `job_flow`). Keep it.

Override is allowed: a PM may pick a different verified tradie and must give a one-line reason. The override is stored. They may not dispatch an opted-out tradie or one whose licence has lapsed; the screen explains why.

### 6. Tenant updates, access, and the PropertyMe paste

Three small pieces that close the loop for the people already in it. They are Phase 1.

**Tenant status, two lines only.** SMS or email to the contact on the report. No app and no account. The aim is to stop the “did anything happen?” call.

- When the job is offered to a tradie: one line, with the `MM-` reference. Example: “We’ve sent your repair (MM-1042) to a plumber.”
- When a tradie accepts: one line, with the reference and the tradie’s name. Example: “Parkes Plumbing has accepted your repair (MM-1042).”

A decline does not get its own message. The next offer is the next one-line update. Longer tenant and owner letters stay in Phase 3.

**Paste-ready PropertyMe summary.** One button on the job, labelled **Copy for PropertyMe**. It copies plain text: `MM` ref, property address, trade, urgency, description, a reference for the photo or voice note, the dispatched tradie, the quoted price, and the status. The button says it is a paste summary. It does not send anything and it does not log into PropertyMe. The copy-into-PropertyMe action already sketched in `portal.js` (`pmSheet`) is the ancestor; this is that paste, with the Phase 1 fields filled in.

**Access notes on the offer.** The field from intake and the concierge is on the tradie’s response page, so a locked gate or a dog is not a surprise. Blank is allowed on the tenant page. On the concierge it is prompted before the offer goes out.

### 7. Office emergency and after-hours

Set up **per office**. A Mandurah after-hours line is not the Bunbury line. The questions are asked when the office is created, and an office admin can change them later.

1. Does this office have an after-hours emergency phone line? Yes or no. If yes, the number.
2. Who should be told about a P1 (critical or urgent) job? Name, role, phone, and email. Saving the list needs at least one person. Leaving it empty is allowed.

The public safety lines stay on the intake page: 000, gas, power, burst water. The office number is extra. It does not replace those.

When a report is triaged P1:

- Dispatch runs as usual: the next eligible verified tradie is offered the job.
- At the same time, each configured contact for **that office** gets an SMS, an email, or both: `MM` ref, property address, trade, urgency, and a one-line description. If the office has an after-hours number, that number is in the message.
- The P1 confirmation screen (the tenant’s thank-you page, and the concierge next step) shows the after-hours number when this office has one.
- No contacts saved: the tradie is still offered the job. The property manager is told that no after-hours contacts are set, and asked to add them. Dispatch does not wait.

A failed text does not hold the offer back. The job shows that the office was not reached.

### 8. Job pack and how long files are kept

**Downloadable job pack.** Every report has one download, for the tenancy file, for the owner, or for a Fair Trading or tribunal dispute. One tap bundles:

1. All photos on the report, as the originals, not thumbnails.
2. Any voice notes.
3. A compliance snapshot of the dispatched tradie **at the time of dispatch**: licence and insurance documents, or the verification record, with expiry dates. A later change to that tradie’s licence does not rewrite the snapshot.
4. A plain-text or PDF summary: `MM` ref, property, trade, urgency, description, access notes, dispatched tradie, quoted price, and the status timeline.

The download is office-scoped, the same rule as reading the report. A property manager can download packs only for jobs in offices they belong to. A principal can download for every office in the agency. The file is not a public link.

**Retention.** Confirmed as two different clocks.

- **Platform, 5 years.** Maintenance Mate keeps uploaded photos, voice notes, and the dispatch-time compliance snapshot for 5 years from the date of the job. After that, those platform files are purged or archived according to the agency’s setting. The config hook stores that choice. **Auto-purge is not built in Slice 1.** Slice 1 writes the policy and saves the setting. Nothing is deleted on a timer.
- **Agency, 7 years, a recommendation.** The platform recommends that the agency download the job pack and keep its own copy for 7 years, in line with WA tenancy record-keeping for tribunal disputes. That sentence sits next to the download button and in onboarding. It is advice to the agency. It is not a promise that Maintenance Mate will still hold the files after 5 years.

### Phase 1 done when

- A tenant who has never seen the product can submit a photo or a voice note from a property QR, on a phone, and receive an `MM-` reference.
- That report is scoped to the right agency, office and property without the tenant typing the address.
- An agency can import a CSV on day one and see those tradies only inside their own office.
- A staff member can confirm “we have used them”, with a date and an optional job, and that confirmation is what puts the tradie in tier 1.
- A new report of a known trade in a covered suburb is offered to a tier-1 tradie when one exists, otherwise to the broader verified pool, otherwise stops and explains.
- That tradie can accept and enter a price, or decline, from the link. A decline offers the job to the next eligible tradie. The job shows the status and any price. After three asks the office is told, and can choose to continue.
- A property manager can lodge the same report for a caller and always sees the next step, including “waiting on a price” or “accepted at $180”.
- The tenant receives one SMS or email when the job is offered, and one when a tradie accepts, including the tradie’s name. They need no account.
- The job has a Copy for PropertyMe button. The text includes the `MM` ref, address, trade, urgency, description, photo or voice-note reference, tradie, price, and status, and it is labelled as a paste, not a send.
- Intake and the concierge both have an access-notes field. A blank one is prompted on the concierge, and the tradie’s offer page shows whatever was entered.
- Each office has its own after-hours number (or none) and its own P1 contact list. Another office’s number is not used.
- A P1 report is offered to the next verified tradie, and that office’s emergency contacts are notified with the `MM` ref, address, trade, urgency, and a one-line description. The after-hours number, when set, is on the P1 confirmation and in that notification.
- With no emergency contacts saved, the tradie is still offered the job, and the PM is prompted to add contacts.
- A PM can download a job pack for a job in their office: original photos, voice notes, the dispatch-time compliance snapshot, and the summary. A job in another office is refused.
- Platform retention is 5 years from the job date for photos, voice notes, and the dispatch-time compliance snapshot, with a config hook for purge or archive after that. Slice 1 does not auto-purge.
- The download button and onboarding recommend that the agency keep its own job-pack copy for 7 years. That line is advice to the agency, not a platform guarantee.
- A second agency, using the same deploy, cannot see the first agency’s reports, properties, uploads or usage history.

## What already exists and stays

Use these; do not rebuild them for their own sake.

- `job_flow` / `job_step` as the report record and the audit trail. Add columns; do not invent a parallel job table.
- `MM-` numbers from `jobs_api.js` `nextWo()` for jobs lodged in the product, and `mm_refs.py` for imported work orders.
- Blob photo store and the 6 MB allow-list. Voice notes use the same store with an audio allow-list.
- Vacate rules, so a scuff and a paint touch-up can still be parked on the outgoing inspection instead of dispatched. P1 is already excluded. Keep that.
- Owner-approval limit (`approval_limit`) once a quote exists. Out of the Phase 1 critical path; do not drop it.
- Join form, consent text, and opt-out. They feed the broader pool and the do-not-contact list.
- Emergency phone numbers on the public page.

The recovery dashboard (`director`, `backlog`, benchmarks in `config.json`) stays available for the agency it was built for. It is not the Phase 1 sales story, and its thresholds stay proposals until that agency confirms them.

## Phase 2 — The desk the office already expects

After the loop is real:

- Move the PM workspace, backlog, properties and directory off the static `window.PORTAL` bundle and onto scoped APIs.
- One trade list. Retire the duplicate in `suppliers_api.js` or `jobs_api.js`.
- Outgoing-inspection queue as a first-class list, using the rules that already work.
- Office overview for a principal: open, urgent, dispatched, unmatched. The safe / watch / risk chips can stay, fed by that office’s own numbers rather than a committed national config.
- A PropertyMe integration, if it is ever agreed. Phase 1 already has the paste button; this phase does not pretend that paste is a send.

## Phase 3 — Owners and the wider directory

Accept, decline, and the price on the job are Phase 1. What remains here:

- Owner approval above the limit, which the lifecycle already models (`awaiting_owner`, `approved`, `declined`).
- Tradie self-join remains reviewed. Approval can verify compliance; it does not mark the tradie preferred for any agency.
- The longer tenant and owner letters that are copy-paste drafts today become real sends. The two one-line status texts are already Phase 1. Tradie offers already go out in Phase 1. Any later tradie contact still respects opt-out.

## Explicitly later

- A native mobile app. The intake page is the product.
- Scraping directories or search engines to invent suppliers (`deep_enrich.py`).
- Ranking tradies by star ratings scraped from the web.
- Automatic dispatch that skips a lapsed licence because the job is urgent.
- Sharing one agency’s usage history with another agency as a marketing score.

## Working agreement

- Phase 1 ships behind the agency login described in `AUTH_AND_AGENCY_LINKING.md`. A public QR is the only unauthenticated write, and it can only create a report for its own property.
- Copy and design follow `DESIGN_SYSTEM.md`. Mockups with Dina cover intake first, then the tradie response link, then sign-in, then the concierge, then the supplier list.
- Engineering rules and the order of refactors are in `CODE_QUALITY.md`.
- No production deploy is part of the documentation change that introduced this plan.
