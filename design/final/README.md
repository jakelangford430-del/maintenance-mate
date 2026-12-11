# Design final — folder guide

The living brief is [`docs/DESIGN_SYSTEM.md`](../../docs/DESIGN_SYSTEM.md). Mockups are being produced with Dina The Designer, starting with the mobile tenant intake, then sign-in, guided reporting, and the supplier list.

This folder is the CSS the portal ships today. It is Palette D (midnight and rose gold): midnight `#171927`, pearl `#F7F3F1`, rose gold `#D4A491`, Cormorant Garamond and Inter. `app/assets/tokens.css`, `app/assets/tokens.json` and `app/assets/app.css` are copies of the files here. Change both copies in the same PR.

The orange-and-blue target (navy `#0F1B3D`, orange `#FF6B3D`, Bricolage Grotesque, Manrope, JetBrains Mono) is specified in the design-system doc. It is not in these token files yet. Do not recolour this CSS until that screen is agreed.

## Files that are in this folder

- `tokens.css` — custom properties. Token names (`--navy-*`, `--champagne-*`) are the v2 names; the values are Palette D.
- `tokens.json` — the same values, plus semantic roles, status colours, grades and contrast results.
- `app.css` — component styles. Imports `tokens.css`.
- `render.py` — Playwright renderer. It expects screen HTML (`director.html`, `pm-workspace.html`, `suppliers.html`, `suppliers-database.html`, `comms.html`, `styleguide.html`) and a `share/` directory. Those screens are not in the repository.

`design/` (v1, navy and brass) and `design/v2/` (including `palettes/`) are archive. Their READMEs describe files that were part of the original handoff and are not all present.

## What still holds

- Status is icon shape + label + colour. Grades are a letter plus a text label and an `aria-label`.
- One primary button per screen. A draft is not a send: the line “nothing sends without approval” stays until dispatch is a real, logged send.
- Tightest Palette D pairs to preserve if you touch this CSS before the retoken: at-risk `#A4481A` on tint `#F9E7DC` (4.97:1, keep the chip at least 13 px / 500), and rose gold `#D4A491` is decorative on light backgrounds (use `#8A5240` for text).
- Breakpoints in the component CSS: the PM workspace was designed mobile first; 640 px and 900 px are the cuts the archive notes use. The tenant intake is specified at 390 px in `docs/DESIGN_SYSTEM.md`.

## Product copy

Agency-facing numbers, office targets and sample letters belong to the agency’s own data, not to this public folder. Vacate rules and category labels live in `app/config.json`. Wording for new screens is in the design-system doc: property, office, tenant, owner, tradie, and a single next step after submit.
