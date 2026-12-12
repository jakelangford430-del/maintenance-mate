import { AGENCY_COPY_NOTE } from "./retention.js";

function page({ title, view }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
  <title>${title}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Manrope:wght@400..800&family=JetBrains+Mono:wght@500..700&display=swap">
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

export const ONBOARDING_NOTE = `Emergency contacts and the after-hours number are set per office on the office screen. Download the job pack and keep your own copy for 7 years. That is a recommendation for the agency, not a platform guarantee. ${AGENCY_COPY_NOTE}`;

const DESK_TITLES = {
  desk: "Concierge desk",
  directory: "Supplier directory",
  import: "Import suppliers",
  office: "Office emergency contacts",
  register: "Register your business",
};

export function deskDocument(view) {
  const title = DESK_TITLES[view] || "Maintenance Mate";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
  <title>${title} · Maintenance Mate</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Manrope:wght@400..800&family=JetBrains+Mono:wght@500..700&display=swap">
  <link rel="stylesheet" href="/assets/tokens.css">
  <link rel="stylesheet" href="/assets/intake.css">
  <link rel="stylesheet" href="/assets/desk.css">
</head>
<body data-view="${view}">
  <div id="app" class="app"></div>
  <script type="module" src="/assets/desk.js"></script>
</body>
</html>`;
}
