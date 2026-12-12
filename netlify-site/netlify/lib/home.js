// Public marketing homepage and its small legal/contact pages. Static HTML, no data, no secrets.
// Design source: Dina The Designer, approved by Jake. Assets live in app/assets/home/.
// v2 premium pass (Dina, Dec 2026): bespoke duotone icons, badge system, pill buttons; Jake approved 13 Dec 2026 (logo rework pending).
// Brand update 13 Dec 2026: Option B "Handled Home" logo and two-weight wordmark (Maintenance 600 / Mate 800), approved by Jake.
// Copy updated 12 Dec 2026: tenants use one agency link and match their home by mobile number or address; QR codes are optional.

export const SIGN_IN_HREF = "/login?next=/desk";
export const CONTACT_EMAIL = "onboarding@justjakey.online";

const FONTS_HREF = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Manrope:wght@400..800&family=JetBrains+Mono:wght@400..700&display=swap";
const HEADER = "<header class=\"wrap nav\">\n  <a class=\"logo\" href=\"/\"><span data-logo=\"38\"></span><span>Maintenance <b>Mate</b></span></a>\n  <a class=\"btn btn-secondary\" href=\"/login?next=/desk\">Sign in</a>\n</header>";
const MAIN = "<main>\n<section class=\"hero\">\n <div class=\"wrap hero-grid\">\n  <div>\n    <div class=\"overline\">For real estate agencies and property managers</div>\n    <h1><span>No app for tenants.</span> <span>No chasing for you.</span></h1>\n    <p class=\"sub\">Your maintenance happens in the background, cutting admin time and all the chasing. Tenants open one link from your welcome email, lease pack or website, enter their mobile number or address, and report the repair from their phone. Your preferred tradies are asked first, then verified tradies from our growing database.</p>\n    <div class=\"cta-row\">\n      <a class=\"btn btn-primary btn-lg\" href=\"/login?next=/desk\">Sign in to your agency <span data-icon=\"arrowR\"></span></a>\n      <div class=\"cta-note\"><span data-icon=\"mail\" data-size=\"18\"></span>For agency staff. Tenants never need to sign in.</div>\n    </div>\n  </div>\n\n  <div class=\"stage\" role=\"img\" aria-label=\"Example: a tenant opens their agency's one link, their home is matched from their mobile number, they report a repair on their phone, and the job is offered to the agency's preferred plumber first.\">\n    <div class=\"tag\" style=\"left:44px;top:42px\"><i></i>Tenant’s phone · no app</div>\n\n    <div class=\"linkcard\">\n      <div class=\"lk-top\">\n        <span class=\"badge badge-sky\"><span data-icon=\"lookup\" data-size=\"26\"></span></span>\n        <div class=\"lk-t\"><b>One link for every property</b><small>Share it in a welcome email, lease pack or your website. Tenants enter their mobile number or address. QR codes are optional.</small></div>\n      </div>\n      <div class=\"lk-field\"><span data-icon=\"pin\" data-size=\"16\"></span>Mobile number or address<span class=\"go\">Find my home</span></div>\n      <div class=\"lk-match\"><span class=\"dotc\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Matched: 14 Example Parade<span class=\"qr\">QR optional</span></div>\n    </div>\n\n    <div class=\"link-chip c1\"><div class=\"st\"></div><div class=\"lc\"><span data-icon=\"note\" data-size=\"15\"></span>Tenant reports on their phone</div><div class=\"st\"></div></div>\n\n    <div class=\"phone\"><div class=\"screen\">\n      <div class=\"island\"></div>\n      <div class=\"sc-top\"><div class=\"sc-logo\"><span data-logo=\"22\"></span><span>Maintenance <b>Mate</b></span></div><span class=\"sos\"><span data-icon=\"emergency\" data-size=\"13\"></span>Emergency?</span></div>\n      <div class=\"addr\"><span class=\"badge badge-sky\"><span data-icon=\"pin\" data-size=\"16\"></span></span><span>14 Example Parade<small>Found from your mobile number</small></span></div>\n      <div class=\"sc-h\">Something need fixing?</div>\n      <div class=\"sc-p\">No login. No app. Just tell us what’s wrong.</div>\n      <div class=\"voice\"><span class=\"mic\"><span data-icon=\"mic\" data-size=\"20\"></span></span><div><b>Record a voice note</b><span class=\"s\">Easiest — no typing</span></div></div>\n      <div class=\"two\">\n        <div class=\"opt\"><span class=\"badge badge-sky\"><span data-icon=\"camera\" data-size=\"17\"></span></span><div>Add a photo<small>Snap or choose</small></div></div>\n        <div class=\"opt\"><span class=\"badge badge-yel\"><span data-icon=\"note\" data-size=\"17\"></span></span><div>Type it out<small>A few words</small></div></div>\n      </div>\n      <div class=\"sc-foot\">Sent straight to your property manager</div>\n    </div></div>\n\n    <div class=\"link-chip c2\"><div class=\"st\"></div><div class=\"lc\"><span data-icon=\"bolt\" data-size=\"15\"></span>Dispatched automatically</div><div class=\"st\"></div></div>\n\n    <div class=\"job\">\n      <div class=\"job-h\"><span class=\"ref\">MM-1042</span><span class=\"pill pill-orange\"><span class=\"dot\"></span>Urgent</span><span class=\"pill pill-grey\" style=\"margin-left:auto\">Example</span></div>\n      <h3>Hot water tap won’t stop dripping</h3>\n      <div class=\"where\"><span data-icon=\"pin\" data-size=\"14\"></span>14 Example Parade</div>\n      <div class=\"tiers\">\n        <div class=\"tier first\"><div class=\"tl\">Your preferred trades · asked first</div>\n          <div class=\"nm\"><span class=\"badge badge-teal\"><span data-icon=\"verified\" data-size=\"18\"></span></span><div>Coastal Flow Plumbing (Example)<small>Accepted · price offer sent</small></div></div></div>\n        <div class=\"tier next\"><span>Verified pool</span><span class=\"pill pill-grey\" style=\"height:22px;font-size:11px\">If declined</span></div>\n      </div>\n    </div>\n  </div>\n </div>\n</section>\n\n<section class=\"sec loop\" id=\"how\">\n <div class=\"wrap\">\n  <div class=\"sec-head\">\n    <div class=\"overline\">How it works</div>\n    <h2>Three steps, and nobody chases.</h2>\n    <p>This is what happens from the moment a tenant spots a problem.</p>\n  </div>\n  <div class=\"steps\">\n    <article class=\"step\">\n      <div class=\"step-top\"><span class=\"badge badge-sky\"><span data-icon=\"lookup\" data-size=\"30\"></span></span><span class=\"num\">01</span></div>\n      <h3>The tenant opens one link</h3>\n      <p>Your agency shares a single link in welcome emails, lease packs or on your website. Tenants enter their mobile number or address and we match their home. They talk, snap or type, and it’s sent. No QR printing required.</p>\n      <ul class=\"ticks\">\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Home matched by mobile number or address</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Voice note, photo or a few typed words</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>A quick urgency check, and no app or account</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Per-property QR codes are an optional extra</li>\n      </ul>\n    </article>\n    <article class=\"step\">\n      <div class=\"step-top\"><span class=\"badge badge-org\"><span data-icon=\"dispatch\" data-size=\"30\"></span></span><span class=\"num\">02</span></div>\n      <h3>A verified tradie is sent the job</h3>\n      <p>Dispatch is automatic, so nobody in your office rings around. Your preferred trades are asked first, then verified suppliers from our database, which we keep growing.</p>\n      <ul class=\"ticks\">\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Tradies accept or decline, and can send a price offer</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Emergency (P1) jobs raise an alert straight away</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Licence, ABN and insurance checked</li>\n      </ul>\n    </article>\n    <article class=\"step\">\n      <div class=\"step-top\"><span class=\"badge badge-teal\"><span data-icon=\"control\" data-size=\"30\"></span></span><span class=\"num\">03</span></div>\n      <h3>Your agency stays in control</h3>\n      <p>Maintenance keeps moving in the background while tenants get status updates without calling you. Plain-English steps mean an offshore VA or local PM can run it.</p>\n      <ul class=\"ticks\">\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Copy a summary for your real estate CRM (e.g. PropertyMe)</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Download a job pack for any job</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>A guided concierge desk for staff lodging a report</li>\n        <li><span class=\"tk\"><span data-icon=\"checkSm\" data-size=\"12\"></span></span>Import your own supplier list</li>\n      </ul>\n    </article>\n    <span class=\"flow f1\" aria-hidden=\"true\"><span data-icon=\"arrowR\" data-size=\"15\"></span></span>\n    <span class=\"flow f2\" aria-hidden=\"true\"><span data-icon=\"arrowR\" data-size=\"15\"></span></span>\n  </div>\n </div>\n</section>\n\n<section class=\"trust-wrap\">\n <div class=\"wrap\">\n  <div class=\"trust\">\n    <div class=\"trust-head\">\n      <div>\n        <div class=\"overline\">Built for real estate agencies and property managers</div>\n        <h2>Built around how your office works.</h2>\n      </div>\n      <p class=\"lead\">Your maintenance happens in the background, so your team spends less time on admin and chasing, whether they’re in the office or an offshore VA team.</p>\n    </div>\n    <div class=\"tgrid\">\n      <div class=\"titem\"><span class=\"fbadge fb-gold\"><span data-icon=\"matt\" data-size=\"28\"></span></span><div><h3>Maintenance Matt, your AI assistant</h3><p>An AI guided assistant for your property management team. It helps keep invoicing consistent and flags when a tradie charges an unusually high price.</p></div></div>\n      <div class=\"titem\"><span class=\"fbadge fb-mint\"><span data-icon=\"database\" data-size=\"28\"></span></span><div><h3>Your trades + our growing database</h3><p>Import your preferred suppliers from day one, backed by our own verified supplier database that’s always growing.</p></div></div>\n      <div class=\"titem\"><span class=\"fbadge fb-sky\"><span data-icon=\"team\" data-size=\"28\"></span></span><div><h3>Ready for your offshore VA team</h3><p>Plain-English guided steps, so your offshore VA or local PM can manage jobs without needing to know every local tradie.</p></div></div>\n      <div class=\"titem\"><span class=\"fbadge fb-gold\"><span data-icon=\"crm\" data-size=\"28\"></span></span><div><h3>Real estate CRM summaries</h3><p>We provide clear job summaries ready to paste into your real estate CRM — like PropertyMe.</p></div></div>\n      <div class=\"titem\"><span class=\"fbadge fb-coral\"><span data-icon=\"beacon\" data-size=\"28\"></span></span><div><h3>Emergency (P1) alerts</h3><p>P1 jobs raise an alert straight away, and tenants in danger are pointed to 000.</p></div></div>\n      <div class=\"titem\"><span class=\"fbadge fb-mint\"><span data-icon=\"verified\" data-size=\"28\"></span></span><div><h3>No supplier grades</h3><p>Tradies are verified, not ranked. No scores or league tables.</p></div></div>\n    </div>\n  </div>\n </div>\n</section>\n</main>";
const FOOTER = "<footer>\n <div class=\"wrap\">\n  <div class=\"foot\">\n    <div class=\"foot-l\">\n      <a class=\"logo\" href=\"/\"><span data-logo=\"34\"></span><span>Maintenance <b>Mate</b></span></a>\n      <p>Property maintenance for Australian real estate agencies and property managers.</p>\n    </div>\n    <div class=\"foot-r\">\n      <nav class=\"foot-links\"><a href=\"/privacy\">Privacy</a><a href=\"/terms\">Terms</a><a href=\"/contact\">Contact</a></nav>\n      <a class=\"btn btn-navy\" href=\"/login?next=/desk\">Sign in</a>\n    </div>\n  </div>\n  <div class=\"legal\"><span>© 2026 Maintenance Mate</span><span>Example names and addresses on this page are for illustration only.</span></div>\n </div>\n</footer>";

function layout({ title, description, content }) {
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_HREF}">
<link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/home/tokens.css">
<link rel="stylesheet" href="/assets/home/home.css">
</head>
<body>
${HEADER}
${content}
${FOOTER}
<script src="/assets/home/icons.js"></script>
<script src="/assets/home/home.js"></script>
</body>
</html>`;
}

export function homeDocument() {
  return layout({
    title: "Maintenance Mate — Property maintenance for Australian real estate agencies",
    description: "Tenants open one link, enter their mobile number or address and report a repair from their phone. Verified tradies are sent the job. Your agency stays in control.",
    content: MAIN,
  });
}

function docPage(title, description, inner) {
  return layout({
    title: `${title} · Maintenance Mate`,
    description,
    content: `<main class="doc"><div class="wrap"><div class="doc-in">${inner}</div></div></main>`,
  });
}

export function privacyDocument() {
  return docPage("Privacy", "How Maintenance Mate handles the information in a repair report.", `
<div class="overline">Privacy</div>
<h1>How we handle your information</h1>
<p>Maintenance Mate helps a real estate agency get a repair reported, sent to a verified tradie and tracked. This page explains in plain English what we collect to do that.</p>
<h2>What we collect</h2>
<ul>
<li><b>Tenant reports:</b> the property, a description, photos, voice notes, access notes, urgency, and the contact details a tenant chooses to give.</li>
<li><b>Tradie details:</b> business, contact and service-area details, licence and insurance information, and the quotes and responses a tradie sends.</li>
<li><b>Agency staff:</b> sign-in details and the actions taken on a job.</li>
</ul>
<h2>How it is used</h2>
<p>Reports go to the agency that manages the property, and to the tradie asked to do the work. The agency can only see jobs for its own offices. We do not sell personal information.</p>
<h2>How long we keep it</h2>
<p>We keep photos, voice notes and tradie compliance evidence for 5 years from the date of the job. We recommend that agencies download the job pack and keep their own copy for 7 years, which matches common Western Australian tenancy record-keeping practice. That is a recommendation to the agency, not a platform guarantee.</p>
<h2>Questions or requests</h2>
<p>To ask what we hold or to have something corrected, <a href="/contact">contact us</a>.</p>
<p class="note">This is a plain-English summary while Maintenance Mate is being set up. It is not yet a formal privacy policy and will be replaced with a reviewed version before general release.</p>`);
}

export function termsDocument() {
  return docPage("Terms", "Plain-English terms for using Maintenance Mate.", `
<div class="overline">Terms</div>
<h1>Terms of use</h1>
<p>Maintenance Mate is a tool that helps real estate agencies and property managers collect repair reports and offer the work to verified tradies.</p>
<h2>Agencies</h2>
<p>Agency staff are responsible for the decisions they make on a job, including who is engaged and what is approved. Marking a tradie as verified for your agency is your own check, and it applies to your agency only.</p>
<h2>Tradies</h2>
<p>Licence and insurance details you enter yourself show as self-declared until an agency or administrator confirms them. Jobs are only offered automatically to tradies who have been verified.</p>
<h2>Emergencies</h2>
<p>Maintenance Mate is not an emergency service. If anyone is in danger, call 000 first.</p>
<h2>Changes</h2>
<p>These terms may change as the product grows. If you have a question, <a href="/contact">contact us</a>.</p>
<p class="note">This is a plain-English summary while Maintenance Mate is being set up. It is not yet a formal legal agreement and will be replaced with a reviewed version before general release.</p>`);
}

export function contactDocument() {
  return docPage("Contact", "Get in touch about Maintenance Mate.", `
<div class="overline">Contact</div>
<h1>Get in touch</h1>
<p>Questions about Maintenance Mate, a demo for your agency, or a tradie wanting to join? Send us an email and we’ll come back to you.</p>
<a class="btn btn-primary btn-lg" href="mailto:${CONTACT_EMAIL}?subject=Maintenance%20Mate">Email ${CONTACT_EMAIL}</a>
<p class="note">Tradie? You can also <a href="/register">register your business</a> and add the suburbs you work in. In an emergency, call 000.</p>`);
}
