# Design system

Maintenance Mate should look like a product an agency is happy to leave on a tenant’s phone and on a principal’s desk. The interaction is simple. The finish is not a generic admin template.

Visual mockups are being drawn with **Dina The Designer**. Order of work:

1. Mobile tenant intake (the QR page).
2. Sign-in and agency linking.
3. Guided reporting for property managers.
4. Supplier list and dispatch result.

This note is the brief for those screens and for the CSS that will follow them. It does not restyle the app. The portal still ships the Palette D files listed below.

## Colour

### Target palette

This is the orange-and-blue scheme to implement. It is **not** in the CSS yet. No token file contains these hex values today.

| Role | Token | Hex | Use |
|---|---|---|---|
| Navy deep | `--navy-950` | `#0A1230` | Page chrome, pressed primary, QR page header |
| Navy | `--navy-900` | `#0F1B3D` | Primary buttons, wordmark, key headings on light |
| Navy soft | `--navy-700` | `#1B2B5E` | Hover on navy, secondary headings |
| Orange | `--orange` | `#FF6B3D` | One accent per screen: primary moment, focus, the step the person is on |
| Orange ink | `--orange-ink` | `#A83A12` | Orange as text or icons on paper. Orange `#FF6B3D` fails as small text on white |
| Orange wash | `--orange-wash` | `#FFE3D6` | Selected chips, upload drop zone, “your tradie” highlight |
| Yellow | `--yellow` | `#FFC93C` | Attention that is not an error: “usage not confirmed”, pending review |
| Teal | `--teal` | `#19C3A8` | Success, licence current, dispatched |
| Sky | `--sky` | `#8FD3FF` | Informational, voice-note waveform, links on navy |
| Paper | `--paper` | `#FFFFFF` | Cards |
| Ground | `--ground` | `#EEF1FA` | Page background |
| Muted | `--muted` | `#3D4A73` | Secondary text on paper. Body copy stays navy, not grey-on-grey |

Status chips keep an icon **and** a word, as the current system already does (`safe` / `watch` / `risk` / `critical` in `app/assets/tokens.json`). Map them onto teal, yellow, orange ink, and a deep red that still clears AA on its tint. Do not communicate preferred / verified / urgent by colour alone.

### What the repo ships today

`app/assets/tokens.css`, `app/assets/tokens.json`, `design/final/tokens.css` and `design/final/tokens.json` are the same Palette D:

- Midnight `#171927` (deep `#0D0E18`), pearl `#F7F3F1`, paper `#FFFCFB`, rose gold `#D4A491` (text `#8A5240`).
- Display face Cormorant Garamond, UI face Inter.
- The token *names* (`--navy-900`, `--champagne`) are leftovers from v2. The values are midnight and rose gold. `design/final/tokens.json` says so in `note`.

`design/tokens.json` is an older navy-and-brass set. `design/v2/palettes/` holds five more experiments. Those folders are archive. New screens do not extend them.

When Dina’s intake screen is agreed, update **both** copies (`app/assets/` and `design/final/`) in one change so they cannot drift. Until that change, leave the running CSS alone.

### Contrast rules worth keeping

From the current `tokens.json` contrast table, carry the discipline forward even though the hues change:

- Body text on the page at least 7:1. Muted `#3D4A73` on paper `#FFFFFF` is about 9:1 and is safe for 15 px UI text.
- Orange `#FF6B3D` is a fill and a large accent, not 14 px text. Use `--orange-ink` for text and icons on paper.
- Yellow `#FFC93C` is a chip fill with navy text on it, never yellow text on white.
- White and sky on navy-deep are the pair for the intake header and for primary buttons.
- A status chip uses icon shape + label + colour. The tightest current pairing (risk on its tint, just under 5:1 at 13 px / 500) is the floor to re-check after the new tints are set.

## Type

| Role | Family | Use |
|---|---|---|
| Display | **Bricolage Grotesque** | Screen titles, the tenant’s one question (“What’s wrong?”), big counts. Weight 560–680. Tight line-height around 1.05–1.15. |
| UI | **Manrope** | Everything a person reads or taps: labels, buttons, help, errors. 400 body, 500 labels, 600 buttons. Body 17 px, line-height 1.5. |
| Figures | **JetBrains Mono** | Job numbers (`MM-1042`), ABNs, dollar amounts, dates in tables. Tabular figures. Do not set paragraphs in mono. |

The current display face is an editorial serif (Cormorant, 64 px / 42 px on mobile). That scale is too large for a phone intake and too delicate for a dispatch result. Bricolage keeps the confidence without the magazine layout.

Load the three families from a single stylesheet import, with `font-display: swap`, the way `tokens.css` already pulls fonts. Fall back to `system-ui` and `ui-monospace`.

Hierarchy for a screen:

- One display title.
- One short lede in Manrope, muted colour, max about 38 rem wide.
- Then the work. A second display heading is for a new section, not for a card.

## Space, radius, depth

Keep the 4 px scale already in the tokens (`4, 8, 12, 16, 24, 40, 64, 96`). Use it generously.

- Tenant page: 20 px page padding, 28 px between questions, card padding 22–28 px. The primary button is full width and at least 52 px tall.
- Agency screens: 24 px padding on a phone, 40 px from 900 px up. Sections separated by 64 px, not by another box.
- Radius: 12 px fields, 20 px cards, 28 px for the intake sheet, pill for the primary button (the current `--r-pill` is right).
- Depth is navy, not pure black. Two layers are enough:
  - Resting card: `0 1px 0 rgba(255,255,255,.7) inset, 0 10px 30px -12px rgba(15,27,61,.12)`
  - Raised sheet (concierge step, dispatch detail): `0 24px 60px -24px rgba(15,27,61,.28)`
- Do not stack cards in a grid as the first thing on a page. The current v2 note still holds: type and space first, one primary button, progressive disclosure for the rest.

## Interactive states

Every control that accepts a tap has all of these. Missing states are how the current UI feels unfinished.

| State | Treatment |
|---|---|
| Rest | Paper on ground, 1 px navy at 8% opacity border |
| Hover | Border moves to navy-soft. Cards lift to the resting shadow if they had none. No layout shift |
| Focus | 2 px `--orange` ring, 2 px offset, visible on keyboard. On navy, the ring is `--sky` |
| Active | Darken one step (`--navy-950` on a navy button). 100 ms, ease `cubic-bezier(.2,.7,.2,1)` which is already `--ease` |
| Disabled | 40% opacity, no shadow, `aria-disabled`, the reason written next to it (“Add a photo, a voice note, or a description”) |
| Loading | Button label swaps to the verb in progress (“Sending…”). The button stays in place |
| Error | `--orange-ink` message under the field, `role="alert"`. The field border matches. Do not use only a toast |
| Success | Teal icon + one sentence. The tenant thank-you page is this state, full screen |

Touch targets are at least 44 px, including the photo, voice and type switcher. The current join form’s 46–48 px fields are the minimum to keep.

## Components to design once and reuse

**Intake capture.** Three equal choices — Photo, Voice, Type — as a segmented control, not three unrelated forms. The chosen one expands. A recorded voice note shows duration and a replay. A photo shows a thumbnail and a remove. The person can add a second kind without losing the first.

**Property chip.** On the QR page, a quiet line: agency name, address, “This link is only for this property.” Confirm, don’t edit.

**Guidance step.** For the concierge: a numbered step, the question, the control, and a one-line why. The next-step panel after submit is the same component with the number replaced by a tick or a pause.

**Trust badges** on a tradie, always icon + words:

- Preferred — orange wash
- Used by your office, with the date — teal
- Uploaded, usage not confirmed — yellow
- Licence current / licence not verified — teal or orange ink
- Covers this suburb — muted

Dispatch result leads with the winning tradie and the reason (“Your office has used them, licence current, covers Mandurah”), then the alternatives collapsed.

**Empty.** A short sentence and the action that fills it. “No tradies on your list yet” plus “Add your tradies”. The current `.empty` pattern is the right idea.

**Tables.** Directory and import preview only. Wrap them so they scroll sideways on a phone, as `design/components.css` already does with `.tablewrap`. The tenant page has no table.

## Surfaces

### Tenant intake

Mobile first, one column, max 480 px. Navy header with the agency wordmark in white, sky used only for the small “secure link” line. Ground behind a single paper card. Orange is the submit button and the active capture mode. No sidebar, no job counts, no other properties. The emergency banner sits above the fold in an orange wash with navy text, the way the current form uses a tinted `.em` block, updated to the new hues.

The thank-you state repeats the reference number in JetBrains Mono and one sentence of what the agency will do.

### Sign-in and agency linking

The same card, centred, as the current login layout in `auth.js` (a column, a short title, one action). Copy is “Email me a sign-in link”, then “Check your email”. Invite acceptance names the agency and the office before the person continues: “You’ve been invited to the Mandurah office at Example Realty.” Errors stay in the card (`role="alert"`), which the current page already does.

A principal creating the first office sees one question per step, not a settings form.

### Guided reporting

Desktop can be two columns from 900 px: the step on the left, the “what happens next” panel on the right. Under 700 px it is one column and the next-step panel pins to the bottom. This matches the breakpoints already used in `design/final` (the PM workspace was designed mobile first; agency screens may breathe more).

Missing-detail prompts are part of the step, not a modal stacked on a modal. The current sheet (`openM` / `.sh-head`) is the right pattern for a quote or a tradie override, and there should be one sheet at a time.

### Supplier list and matching

An office list, grouped by trade. Each row is a name, the trust badges, the suburb, and one action (Confirm usage, or View dispatch). Filters: trade, suburb, preferred, usage confirmed, licence. The broader verified pool is a separate section titled as a network, visually quieter than “your tradies”, so a PM does not think a stranger’s plumber is already on their books.

Import is a preview table: valid rows, and rows that failed, before anything is saved.

## Motion and voice

Motion explains state (sheet in, chip selected) and stays under 200 ms. No page-load animation on the tenant form.

Voice notes are a first-class control, drawn as carefully as the photo button. A pulsing red dot is not enough; show recording, a stop control, and the clip.

Tone of copy: calm, specific, short. “We sent this to Akira Electrical” rather than “Your request has been successfully submitted.” The current drafts’ line — nothing sends until a person approves — remains true wherever the product is still only copying text.

## Collaboration note

Dina owns the mockups. Engineering owns the tokens and the components once a screen is agreed. Intake mockups are the ones that can change the token values; later screens inherit them. Do not introduce a second accent, a second display face, or a one-off hex in a feature PR.

Accessibility checks on each agreed screen: focus order, labels on the photo and voice inputs, contrast of orange-ink and teal on their washes, and the intake page at 390 px wide. The current design notes already record AA pairs for Palette D; redo that table when the orange-and-blue tokens land, and keep the worst pair visible in `tokens.json` the way Palette D does.
