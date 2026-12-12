import { AGENCY_COPY_NOTE } from "./retention.js";

function page({ title, view }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${title}</title>
  <link rel="stylesheet" href="/assets/tokens.css">
  <link rel="stylesheet" href="/assets/intake.css">
</head>
<body data-view="${view}">
  <div id="app" class="app"></div>
  <script src="/assets/intake.js"></script>
</body>
</html>`;
}

export function intakeDocument() {
  return page({ title: "Report a repair · Maintenance Mate", view: "intake" });
}

export function respondDocument() {
  return page({ title: "Job response · Maintenance Mate", view: "respond" });
}

export function statusDocument() {
  return page({ title: "Report status · Maintenance Mate", view: "status" });
}

export function qrDocument() {
  return page({ title: "Example property links · Maintenance Mate", view: "qr" });
}

export const ONBOARDING_NOTE = `Office setup still to come on screen in Slice 1.1. Until then, emergency contacts and the after-hours number are stored per office. Download the job pack and keep your own copy for 7 years. That is a recommendation for the agency, not a platform guarantee. ${AGENCY_COPY_NOTE}`;
