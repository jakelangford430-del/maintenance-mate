const $ = (sel, root = document) => root.querySelector(sel);
const app = document.getElementById("app");
const view = document.body.dataset.view;
const params = new URLSearchParams(location.search);

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function shell(inner) {
  app.innerHTML = `<header class="top"><div class="top-row"><img class="brand-mark" src="/assets/brand/favicon.svg" alt="" width="40" height="40"><div><p class="secure">Secure property link</p><p class="brand"><span>Maintenance <b>Mate</b></span></p></div></div></header><main class="wrap">${inner}</main>`;
}

function propertyToken() {
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === "p" && parts[1]) return decodeURIComponent(parts[1]);
  return params.get("property") || "";
}

async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    const box = document.createElement("textarea");
    box.value = text;
    document.body.appendChild(box);
    box.select();
    document.execCommand("copy");
    box.remove();
    button.textContent = "Copied";
  }
}

function retentionNote(retention) {
  return `<div class="note"><b>Keep your own copy for 7 years.</b> ${esc(retention?.agency_note || "Download the job pack and keep your own copy for 7 years. This is a recommendation for the agency, not a platform guarantee. Proposed platform retention is 5 years. Nothing is deleted automatically.")}</div>`;
}

async function renderIntake() {
  const token = propertyToken();
  shell(`<section class="card"><p class="kicker">Loading the property</p><h1>What’s wrong?</h1></section>`);
  const res = await fetch(`/api/intake/property?property=${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    shell(`<section class="card"><h1>This link isn’t valid</h1><p class="lede">${esc(data.error || "Ask your property manager for a new QR code.")}</p></section>`);
    return;
  }
  const property = data.property;
  shell(`<section class="card">
    <p class="kicker">${esc(property.agency_name)} · ${esc(property.office_name)}</p>
    <h1>What’s wrong?</h1>
    <p class="lede">No app and no login. This link is only for this property.</p>
    <div class="prop"><b>${esc(property.address)}</b><span>${esc(property.label || "This link is only for this property.")}</span></div>
    <div class="banner" id="safety"><b>If anyone is in danger, call 000.</b> Gas smell: if it is safe, turn the gas off at the meter and call ATCO Gas on 13 13 52. Sparking or no power: stay clear and call Western Power on 13 13 51.</div>
    <img src="/assets/brand/matt-neutral.svg" alt="" width="72" height="72">
    <form id="report">
      <input type="hidden" name="property" value="${esc(property.slug)}">
      <p class="kicker">How urgent is it?</p>
      <div class="choices" role="radiogroup" aria-label="Urgency">
        <button type="button" class="urg on" data-urg="routine">Routine<br><span class="muted">3–5 days</span></button>
        <button type="button" class="urg" data-urg="urgent">Urgent<br><span class="muted">24–48 hrs</span></button>
        <button type="button" class="urg" data-urg="emergency">Emergency<br><span class="muted">Call 000 first</span></button>
      </div>
      <input type="hidden" name="urgency" value="routine">
      <p class="kicker">Tell us in any way you like</p>
      <div class="choices">
        <button type="button" class="choice on" data-mode="type">Type</button>
        <button type="button" class="choice" data-mode="photo">Photo</button>
        <button type="button" class="choice" data-mode="voice">Voice</button>
      </div>
      <label class="field" id="type-box">Description<textarea name="description" maxlength="2000" placeholder="The kitchen tap is leaking"></textarea></label>
      <div id="photo-box" class="hidden">
        <label class="field">Photos<input name="photos" type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple></label>
        <div class="previews" id="thumbs"></div>
      </div>
      <div id="voice-box" class="hidden">
        <div class="voice-row">
          <button type="button" class="ghost" id="rec">Record</button>
          <span class="muted" id="rec-state">Or attach a recording if the mic isn’t available.</span>
        </div>
        <audio id="play" controls class="hidden"></audio>
        <label class="field">Attach a recording<input name="voice" type="file" accept="audio/*"></label>
        <label class="field">Editable note from the recording<textarea name="transcript" maxlength="2000" placeholder="You can type this if the browser can’t transcribe"></textarea></label>
      </div>
      <label class="field">Access notes<input name="access_notes" type="text" maxlength="500" placeholder="Gate code, pets, parking, best time to call"></label>
      <label class="field">Where in the property?<input name="location" type="text" maxlength="120" placeholder="Kitchen, main bathroom"></label>
      <div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
      <p class="err" id="err" role="alert"></p>
      <button class="cta" id="send" type="submit">Send report</button>
    </form>
  </section>`);
  const form = $("#report");
  let urgency = "routine";
  let photos = [];
  let recording = null;
  form.querySelectorAll("[data-urg]").forEach((button) => {
    button.onclick = () => {
      urgency = button.dataset.urg;
      form.urgency.value = urgency;
      form.querySelectorAll("[data-urg]").forEach((item) => item.classList.toggle("on", item === button));
      $("#safety").classList.toggle("hot", urgency === "emergency");
    };
  });
  form.querySelectorAll("[data-mode]").forEach((button) => {
    button.onclick = () => {
      form.querySelectorAll("[data-mode]").forEach((item) => item.classList.toggle("on", item === button));
      $("#type-box").classList.toggle("hidden", false);
      $("#photo-box").classList.toggle("hidden", button.dataset.mode === "type" && !photos.length);
      $("#voice-box").classList.toggle("hidden", button.dataset.mode !== "voice");
      if (button.dataset.mode === "photo") $("#photo-box").classList.remove("hidden");
    };
  });
  form.photos.onchange = () => {
    const incoming = [...form.photos.files];
    const bad = incoming.find((file) => file.size > 6 * 1024 * 1024 || !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type));
    if (incoming.length + photos.length > 6 || bad) {
      $("#err").textContent = bad ? `“${bad.name}” isn’t a photo we can use, or it’s over 6 MB.` : "You can attach up to 6 photos.";
      form.photos.value = "";
      return;
    }
    $("#err").textContent = "";
    photos = photos.concat(incoming);
    paintPhotos();
    form.photos.value = "";
  };
  function paintPhotos() {
    $("#thumbs").innerHTML = photos.map((file, index) => `<figure><img alt="" src="${URL.createObjectURL(file)}"><button type="button" data-rm="${index}">Remove</button></figure>`).join("");
    if (photos.length) $("#photo-box").classList.remove("hidden");
  }
  $("#thumbs").onclick = (event) => {
    const button = event.target.closest("[data-rm]");
    if (!button) return;
    photos.splice(Number(button.dataset.rm), 1);
    paintPhotos();
  };
  const rec = $("#rec");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    $("#rec-state").textContent = "This browser can’t record. Type the note, or attach a recording.";
    rec.disabled = true;
  } else {
    let media = null;
    let chunks = [];
    rec.onclick = async () => {
      if (media) {
        media.stop();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        media = new MediaRecorder(stream);
        chunks = [];
        media.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        media.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          recording = new File(chunks, "voice-note.webm", { type: media.mimeType || "audio/webm" });
          const audio = $("#play");
          audio.src = URL.createObjectURL(recording);
          audio.classList.remove("hidden");
          $("#rec-state").textContent = "Recording ready. You can play it back.";
          rec.textContent = "Record again";
          media = null;
        };
        media.start();
        rec.textContent = "Stop";
        $("#rec-state").textContent = "Recording…";
        const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (Speech && !form.transcript.value) {
          const speech = new Speech();
          speech.lang = "en-AU";
          speech.onresult = (event) => { form.transcript.value = event.results[0][0].transcript; };
          try { speech.start(); } catch { /* optional */ }
        }
      } catch {
        $("#rec-state").textContent = "The mic isn’t available. Type the note, or attach a recording.";
      }
    };
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = $("#send");
    button.disabled = true;
    button.textContent = "Sending…";
    $("#err").textContent = "";
    const body = new FormData();
    body.set("property", property.slug);
    body.set("urgency", urgency);
    body.set("description", form.description.value);
    body.set("access_notes", form.access_notes.value);
    body.set("location", form.location.value);
    body.set("transcript", form.transcript.value);
    body.set("website", form.website.value);
    photos.forEach((file) => body.append("photos", file));
    const voice = recording || (form.voice.files && form.voice.files[0]);
    if (voice) body.set("voice", voice);
    const sent = await fetch("/api/intake", { method: "POST", body });
    const result = await sent.json().catch(() => ({}));
    if (!sent.ok) {
      $("#err").textContent = result.error || "The report was not saved.";
      button.disabled = false;
      button.textContent = "Send report";
      return;
    }
    renderDone(result);
  };
}

function renderDone(result) {
  const report = result.report;
  const supplier = result.dispatch?.supplier?.name;
  const phone = result.emergency?.after_hours_phone;
  const missing = result.emergency?.missing_emergency_contacts;
  shell(`<section class="card">
    <img src="/assets/brand/matt-cheer.svg" alt="" width="84" height="84">
    <p class="kicker">${esc(report.agency_name)}</p>
    <h1>We’ve got it</h1>
    <p class="ref">${esc(report.wo)}</p>
    <p>${supplier ? `Matched with <b>${esc(supplier)}</b>.` : "No verified tradie is available yet. The office has the report."}</p>
    ${phone ? `<div class="banner hot"><b>After-hours line</b>${esc(phone)}</div>` : ""}
    ${missing ? `<p class="err">The office has no after-hours contacts on file. The report was still lodged.</p>` : ""}
    <ol class="timeline">${(result.timeline || []).map((step) => `<li><i class="dot"></i><div><b>${esc(step.title)}</b><div class="muted">${esc(step.detail)}</div></div></li>`).join("")}</ol>
    <button class="ghost" id="copy" type="button">Copy summary for PropertyMe</button>
    <p class="muted">This is a paste summary. Nothing is sent to PropertyMe.</p>
    ${retentionNote(result.retention)}
    <p class="muted"><a href="${esc(result.urls.status)}">Open the status page</a></p>
  </section>`);
  $("#copy").onclick = () => copyText(result.propertyMeSummary, $("#copy"));
}

async function renderRespond() {
  const token = params.get("token") || "";
  const res = await fetch(`/api/respond?token=${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    shell(`<section class="card"><h1>This link isn’t valid</h1><p>${esc(data.error || "")}</p></section>`);
    return;
  }
  const job = data.job;
  const file = (key) => `/api/intake/file?key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}`;
  shell(`<section class="card">
    <img src="/assets/brand/matt-search.svg" alt="" width="72" height="72">
    <p class="kicker">${esc(job.trade)} · ${esc(job.urgency_label)}</p>
    <h1>${esc(job.suburb)}</h1>
    <p class="ref">${esc(job.wo)}</p>
    <p>${esc(job.address)}</p>
    <p>${esc(job.description || job.voice_transcript || "No typed description.")}</p>
    ${job.voice_transcript ? `<p class="muted">Transcript: ${esc(job.voice_transcript)}</p>` : ""}
    ${job.access_notes ? `<div class="banner"><b>Access</b>${esc(job.access_notes)}</div>` : ""}
    <div class="previews">${(job.photos || []).map((photo) => `<figure><img alt="${esc(photo.name)}" src="${file(photo.key)}"></figure>`).join("")}</div>
    ${job.voice ? `<audio controls src="${file(job.voice.key)}"></audio>` : ""}
    <p class="err" id="err" role="alert"></p>
    <form id="accept">
      <label class="field">Price offer, AUD<input name="quoted_price" inputmode="decimal" placeholder="180.00"></label>
      <label class="field">Note<input name="response_note" type="text" maxlength="500" placeholder="Parts on the van"></label>
      <label class="field">Earliest availability<input name="availability" type="text" maxlength="120" placeholder="Thursday morning"></label>
      <button class="cta" type="submit">Accept</button>
    </form>
    <form id="decline">
      <label class="field">Decline reason<input name="decline_reason" type="text" maxlength="300" placeholder="Optional"></label>
      <button class="ghost" type="submit">Decline</button>
    </form>
  </section>`);
  const send = async (action, form) => {
    $("#err").textContent = "";
    const body = Object.fromEntries(new FormData(form).entries());
    body.action = action;
    const sent = await fetch(`/api/respond?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await sent.json().catch(() => ({}));
    if (!sent.ok) { $("#err").textContent = result.error || "Not saved."; return; }
    const name = result.dispatch?.supplier?.name;
    shell(`<section class="card"><img src="/assets/brand/matt-cheer.svg" alt="" width="72" height="72"><h1>${action === "accept" ? "Accepted" : "Passed on"}</h1><p class="ref">${esc(result.report.wo)}</p><p>${action === "accept" ? "The office can see your price." : (name ? `Offered next to ${esc(name)}.` : "No further verified tradie was available.")}</p></section>`);
  };
  $("#accept").onsubmit = (event) => { event.preventDefault(); send("accept", event.target); };
  $("#decline").onsubmit = (event) => { event.preventDefault(); send("decline", event.target); };
}

async function renderStatus() {
  const token = params.get("token") || "";
  const res = await fetch(`/api/job?token=${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    shell(`<section class="card"><h1>Report not found</h1><p>${esc(data.error || "")}</p></section>`);
    return;
  }
  const report = data.report;
  const phone = data.emergency?.after_hours_phone;
  shell(`<section class="card">
    <p class="kicker">${esc(report.office_name)}</p>
    <h1>${esc(report.wo)}</h1>
    <p>Status: <b>${esc(report.status)}</b></p>
    <p>${esc(report.supplier_name || "No tradie yet")} ${report.quoted_price == null ? "" : `· $${Number(report.quoted_price).toFixed(2)} AUD`}</p>
    ${phone ? `<div class="banner hot"><b>After-hours line</b>${esc(phone)}</div>` : ""}
    <button class="ghost" id="copy" type="button">Copy summary for PropertyMe</button>
    <p class="muted">Paste summary only. Nothing is sent to PropertyMe.</p>
    <button class="cta" id="pack" type="button">Download job pack</button>
    ${retentionNote(data.retention)}
    <ul class="timeline">${(data.events || []).map((event) => `<li><i class="dot"></i><div>${esc(event.summary)}</div></li>`).join("")}</ul>
  </section>`);
  $("#copy").onclick = () => copyText(data.propertyMeSummary, $("#copy"));
  $("#pack").onclick = async () => {
    const pack = await fetch(`/api/job-pack?ref=${encodeURIComponent(report.wo)}`, { credentials: "same-origin" });
    if (pack.status === 401) {
      $("#pack").textContent = "Sign in as this office to download";
      return;
    }
    if (!pack.ok) { $("#pack").textContent = "Download isn’t available"; return; }
    const blob = await pack.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${report.wo}-job-pack.zip`;
    link.click();
  };
}

async function renderQr() {
  const res = await fetch("/api/intake/properties");
  const data = await res.json().catch(() => ({ properties: [] }));
  const cards = await Promise.all(data.properties.map(async (property) => {
    const qr = await fetch(`/api/intake/qr?property=${encodeURIComponent(property.slug)}`).then((item) => item.json());
    return `<article class="card qr-card"><p class="kicker">${esc(property.label)}</p><h2>${esc(property.address)}</h2><div>${qr.svg || ""}</div><p><a href="${esc(qr.url)}">${esc(qr.url)}</a></p></article>`;
  }));
  shell(`<section class="card"><img src="/assets/brand/matt.svg" alt="" width="72" height="72"><p class="kicker">Example properties</p><h1>Property links</h1><p class="lede">These are labelled example tenancies for testing. No real tenant details are in this list.</p><div class="note"><b>Office setup.</b> Emergency contacts and the after-hours number are stored per office, not for the whole agency. The setup screen is Slice 1.1. ${esc(data.properties.length ? "Download each job pack and keep the agency’s own copy for 7 years. That is a recommendation, not a platform guarantee. Proposed platform retention is 5 years from the job date, and nothing is deleted automatically." : "")}</div></section>${cards.join("")}`);
}

if (view === "respond") renderRespond();
else if (view === "status") renderStatus();
else if (view === "qr") renderQr();
else renderIntake();
