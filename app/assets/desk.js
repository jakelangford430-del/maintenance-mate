import { TRADE_LABELS } from "./trades.js";

const $ = (sel, root = document) => root.querySelector(sel);
const app = document.getElementById("app");
const view = document.body.dataset.view;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function nav(current) {
  const links = [
    ["/desk", "Concierge", "desk"],
    ["/directory", "Directory", "directory"],
    ["/import", "Import", "import"],
    ["/office", "Office", "office"],
  ];
  if (current === "register") return `<p class="secure">For tradespeople</p>`;
  return `<nav class="nav">${links.map(([href, label, id]) => `<a class="${id === current ? "on" : ""}" href="${href}">${label}</a>`).join("")}</nav>`;
}

function shell(inner) {
  app.innerHTML = `<header class="top wide"><div class="top-row"><img class="brand-mark" src="/assets/brand/favicon.svg" alt="" width="40" height="40"><div><p class="secure wm"><span>Maintenance <b>Mate</b></span></p><p class="brand">${esc(document.title.replace(" · Maintenance Mate", ""))}</p></div></div>${nav(view)}</header><main class="desk">${inner}</main>`;
}

async function getJson(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

function badges(list) {
  return (list || []).map((badge) => `<span class="badge ${esc(badge.code)}">${esc(badge.label)}</span>`).join(" ");
}

function verifyForm(id) {
  return `<form class="verify" data-id="${esc(id)}">
    <label class="check"><input type="checkbox" name="agency_licence_checked" value="yes"> Licence checked</label>
    <label class="check"><input type="checkbox" name="agency_insurance_sighted" value="yes"> Insurance sighted</label>
    <label class="field">Note<input name="agency_verification_note" maxlength="500" placeholder="Optional. Used them last winter, licence sighted."></label>
    <button class="primary" type="submit">Verify this contractor</button>
    <p class="alert" hidden></p>
  </form>`;
}

async function postVerify(form) {
  const body = {
    contractor_id: form.dataset.id,
    agency_licence_checked: form.agency_licence_checked.checked,
    agency_insurance_sighted: form.agency_insurance_sighted.checked,
    agency_verification_note: form.agency_verification_note.value,
  };
  const { res, data } = await getJson("/api/directory/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const alert = $(".alert", form);
  if (!res.ok) {
    alert.hidden = false;
    alert.textContent = data.error || "Could not verify.";
    return false;
  }
  alert.hidden = false;
  alert.textContent = "Verified for your agency only.";
  return true;
}

function contractorCard(row) {
  return `<article class="supplier" data-contractor="${esc(row.id)}">
    <div class="card-row"><b>${esc(row.business_name)}</b>${badges(row.badges)}</div>
    <p class="muted">${esc((row.trades || []).join(", ") || "Trade not set")} · ${esc((row.service_suburbs || []).slice(0, 4).join(", ") || row.region || "Area not set")}${row.after_hours ? " · After hours" : ""}</p>
    <p class="muted">Preferred ${row.is_preferred ? "yes" : "no"} · Usage confirmed ${row.usage_confirmed ? `yes, ${esc(row.usage_confirmed_by || "")} ${esc(row.usage_confirmed_at || "")} ${esc(row.confirmed_job_ref || "")}` : "no"}</p>
    ${row.licence_number ? `<p class="muted">Licence ${esc(row.licence_type || "")} ${esc(row.licence_number)} exp ${esc(row.licence_expiry || "n/a")}</p>` : ""}
    ${row.insurance_provider ? `<p class="muted">Insurance ${esc(row.insurance_provider)} ${esc(row.insurance_policy || "")} exp ${esc(row.insurance_expiry || "n/a")}</p>` : ""}
    <div class="actions">
      <button type="button" class="ghost prefer" data-id="${esc(row.id)}" data-preferred="${row.is_preferred ? "no" : "yes"}">${row.is_preferred ? "Clear preferred" : "Mark preferred"}</button>
      <button type="button" class="ghost use" data-id="${esc(row.id)}">Confirm use</button>
    </div>
    <form class="usage" data-id="${esc(row.id)}" hidden>
      <div class="grid-2">
        <label class="field">Staff name<input name="usage_confirmed_by" required></label>
        <label class="field">Date<input name="usage_confirmed_at" type="date" required></label>
        <label class="field">Job reference<input name="confirmed_job_ref" required placeholder="MM-1001"></label>
      </div>
      <button class="primary" type="submit">Save usage confirmation</button>
      <p class="alert" hidden></p>
    </form>
    ${row.agency_verified ? `<p class="muted">Agency-verified by ${esc(row.agency_verified_by)} at ${esc(row.agency_verified_at)}. Licence checked. Insurance sighted. ${esc(row.agency_verification_note || "")}</p>` : verifyForm(row.id)}
  </article>`;
}

function notificationBanner(note) {
  return `<section class="notice" data-note="${esc(note.id)}">
    <img class="matt" src="/assets/brand/matt-search.svg" alt="">
    <b>New contractor available in your area</b>
    <p>${esc(note.business_name)} · ${esc(note.trade || "Trade")} · ${esc((note.matched_suburbs || []).join(", "))}</p>
    <p class="muted">Self-declared licence ${esc(note.licence_type || "")} ${esc(note.licence_number || "not given")} exp ${esc(note.licence_expiry || "n/a")}. Insurance ${esc(note.insurance_provider || "not given")} ${esc(note.insurance_policy || "")} exp ${esc(note.insurance_expiry || "n/a")}.</p>
    <span class="badge self_registered_pending">${esc(note.badge)}</span>
    ${verifyForm(note.contractor_id)}
  </section>`;
}

async function bindDirectory(root) {
  root.addEventListener("submit", async (event) => {
    const form = event.target;
    if (form.classList.contains("verify")) {
      event.preventDefault();
      if (await postVerify(form) && view !== "desk") setTimeout(() => location.reload(), 400);
    }
    if (form.classList.contains("usage")) {
      event.preventDefault();
      const { res, data } = await getJson("/api/usage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: form.dataset.id,
          usage_confirmed: true,
          usage_confirmed_by: form.usage_confirmed_by.value,
          usage_confirmed_at: form.usage_confirmed_at.value,
          confirmed_job_ref: form.confirmed_job_ref.value,
        }),
      });
      const alert = $(".alert", form);
      alert.hidden = false;
      alert.textContent = res.ok ? "Usage confirmed. Preferred is unchanged." : (data.error || "Could not save.");
    }
  });
  root.addEventListener("click", async (event) => {
    const prefer = event.target.closest(".prefer");
    const use = event.target.closest(".use");
    if (prefer) {
      await getJson("/api/usage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: prefer.dataset.id, is_preferred: prefer.dataset.preferred === "yes" }),
      });
      location.reload();
    }
    if (use) {
      const form = root.querySelector(`.usage[data-id="${CSS.escape(use.dataset.id)}"]`);
      if (form) form.hidden = false;
    }
  });
}

async function renderDirectory() {
  shell(`<section class="card"><p class="kicker">Loading directory</p></section>`);
  const { data } = await getJson("/api/directory");
  const notes = (data.notifications || []).map(notificationBanner).join("");
  const cards = (data.contractors || []).map(contractorCard).join("") || `<p>No contractors in this view yet.</p>`;
  shell(`<section class="card"><p class="kicker">Supplier directory</p><h1>Who can you send?</h1><p class="lede">Unverified and self-registered contractors stay visible. Auto-dispatch still needs a platform licence and insurance check, or your agency’s own verification.</p>${notes}<div id="list">${cards}</div></section>`);
  bindDirectory(app);
}

const deskState = { step: 1, properties: [], report: null, directory: null };

async function renderDesk() {
  if (!deskState.properties.length) {
    const { data } = await getJson("/api/intake/properties");
    deskState.properties = data.properties || [];
  }
  const steps = ["Property & tenant", "Issue", "Suppliers", "Dispatch"].map((label, index) => {
    const n = index + 1;
    return `<div class="step-pill ${deskState.step === n ? "on" : ""}">Step ${n}: ${label}</div>`;
  }).join("");
  let body = "";
  if (deskState.step === 1) {
    const options = deskState.properties.map((property) => `<option value="${esc(property.slug)}">${esc(property.address)}</option>`).join("");
    body = `<form id="step1"><label class="field">Property<select name="property" required>${options}</select></label>
      <div class="grid-2"><label class="field">Tenant name<input name="tenant_name" required placeholder="Example Tenant"></label>
      <label class="field">Tenant contact<input name="tenant_contact" required placeholder="0400 000 000"></label></div>
      <div class="actions"><button class="primary" type="submit">Next</button></div></form>`;
  } else if (deskState.step === 2) {
    const trades = TRADE_LABELS.map((label) => `<option>${esc(label)}</option>`).join("");
    body = `<form id="step2">
      <div class="grid-2"><label class="field">Trade<select name="trade">${trades}</select></label>
      <label class="field">Urgency<select name="urgency"><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option></select></label></div>
      <label class="field">What is wrong?<textarea name="description" required placeholder="Kitchen tap is leaking"></textarea></label>
      <p class="kicker">Access notes</p>
      <p class="lede" id="access-prompt">Add any missing structured access notes: gate codes, pets, entry instructions, and parking.</p>
      <div class="grid-2">
        <label class="field">Gate code<input name="gate" placeholder="Side gate code 1234"></label>
        <label class="field">Pets<input name="pets" placeholder="Dog in the yard"></label>
        <label class="field">Entry instructions<input name="entry" placeholder="Lockbox on the front door"></label>
        <label class="field">Parking<input name="parking" placeholder="Park on the verge"></label>
      </div>
      <label class="field">Photos<input name="photos" type="file" accept="image/*" multiple></label>
      <label class="field">Voice note<input name="voice" type="file" accept="audio/*"></label>
      <div class="actions"><button class="ghost" type="button" id="back">Back</button><button class="primary" type="submit">Next</button></div>
      <p class="alert" id="access-missing" hidden></p>
    </form>`;
  } else if (deskState.step === 3) {
    const data = deskState.directory || { contractors: [], notifications: [] };
    body = `${(data.notifications || []).map(notificationBanner).join("")}
      <div id="list">${(data.contractors || []).map((row) => `${contractorCard(row)}<button class="warn pick" data-id="${esc(row.id)}" type="button">Dispatch this contractor</button>`).join("")}</div>
      <div class="actions"><button class="ghost" type="button" id="back">Back</button><button class="primary" type="button" id="auto">Auto-dispatch verified tradie</button></div>
      <p class="alert" id="dispatch-error" hidden></p>`;
  } else {
    const report = deskState.report || {};
    const dispatch = deskState.dispatch;
    body = `<img class="matt" src="/assets/brand/matt-cheer.svg" alt="">
      <p class="kicker">${esc(report.wo || "")}</p>
      <h1>${dispatch ? `Offered to ${esc(dispatch.supplier.name)}` : "No tradie dispatched"}</h1>
      <p>${esc(dispatch?.reason || report.status || "")}</p>
      <p class="muted">${esc(dispatch?.compliance_snapshot?.verification_label || "")}</p>
      <pre id="summary">${esc(deskState.summary || "")}</pre>
      <div class="actions">
        <button class="primary" type="button" id="copy">Copy for PropertyMe</button>
        <a class="ghost" href="/api/job-pack?ref=${encodeURIComponent(report.wo || "")}">Download job pack</a>
      </div>
      <div class="note"><b>Keep your own copy for 7 years.</b> This is a recommendation for the agency, not a platform guarantee. Nothing is deleted automatically.</div>
      <p class="muted">Live status stays on this job. The tradie accepts or declines from their link. No text is sent in this test.</p>`;
  }
  shell(`<section class="card"><div class="steps">${steps}</div><h1>Concierge desk</h1>${body}</section>`);
  wireDesk();
}

function wireDesk() {
  const back = $("#back");
  if (back) back.onclick = () => { deskState.step -= 1; renderDesk(); };
  const form1 = $("#step1");
  if (form1) form1.onsubmit = (event) => {
    event.preventDefault();
    deskState.intake = Object.fromEntries(new FormData(form1).entries());
    deskState.step = 2;
    renderDesk();
  };
  const form2 = $("#step2");
  if (form2) {
    const prompt = $("#access-missing");
    const refreshPrompt = () => {
      const data = new FormData(form2);
      const missing = ["gate", "pets", "entry", "parking"].filter((key) => !String(data.get(key) || "").trim());
      const labels = { gate: "gate codes", pets: "pets", entry: "entry instructions", parking: "parking" };
      if (missing.length) {
        prompt.hidden = false;
        prompt.textContent = `Still missing: ${missing.map((key) => labels[key]).join(", ")}. Add them if you have them.`;
      } else prompt.hidden = true;
    };
    form2.addEventListener("input", refreshPrompt);
    refreshPrompt();
    form2.onsubmit = async (event) => {
      event.preventDefault();
      const data = new FormData(form2);
      for (const [key, value] of Object.entries(deskState.intake || {})) data.append(key, value);
      const { res, body } = await fetch("/api/concierge", { method: "POST", body: data }).then(async (response) => ({ res: response, body: await response.json() }));
      if (!res.ok) {
        prompt.hidden = false;
        prompt.textContent = body.error || "Could not save the job.";
        return;
      }
      deskState.report = body.report;
      deskState.step = 3;
      const directory = await getJson(`/api/directory?trade=${encodeURIComponent(body.report.trade || "")}&suburb=${encodeURIComponent(body.report.suburb || "")}`);
      deskState.directory = directory.data;
      renderDesk();
    };
  }
  const auto = $("#auto");
  if (auto) auto.onclick = () => dispatchChosen("");
  app.querySelectorAll(".pick").forEach((button) => { button.onclick = () => dispatchChosen(button.dataset.id); });
  bindDirectory(app);
  const copy = $("#copy");
  if (copy) copy.onclick = async () => {
    const text = $("#summary")?.textContent || "";
    try { await navigator.clipboard.writeText(text); } catch { /* the summary stays on screen */ }
    copy.textContent = "Copied";
  };
}

async function dispatchChosen(supplierId) {
  const { res, data } = await getJson("/api/concierge/dispatch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ref: deskState.report.wo, supplier_id: supplierId || undefined }),
  });
  if (!res.ok) {
    const alert = $("#dispatch-error");
    if (alert) { alert.hidden = false; alert.textContent = data.error || "That contractor cannot be dispatched."; }
    return;
  }
  deskState.report = data.report;
  deskState.dispatch = data.dispatch;
  deskState.summary = data.propertyMeSummary;
  deskState.step = 4;
  renderDesk();
}

function renderRegister() {
  const trades = TRADE_LABELS.map((label) => `<label class="check"><input type="checkbox" name="trades" value="${esc(label)}"> ${esc(label)}</label>`).join("");
  shell(`<section class="card">
    <img class="matt" src="/assets/brand/matt-cheer.svg" alt="">
    <h1>Register for work</h1>
    <p class="lede">Tell us your trade, licence, and insurance. Your status stays <b>self-registered, pending verification</b> until an agency checks you. You will not be auto-offered jobs before that.</p>
    <form id="reg">
      <div class="grid-2">
        <label class="field">Business name<input name="business_name" required></label>
        <label class="field">Contact name<input name="contact_name" required></label>
        <label class="field">Phone<input name="phone" required></label>
        <label class="field">Email<input name="email" type="email" required></label>
        <label class="field">ABN<input name="abn" inputmode="numeric" placeholder="11 digits, optional"></label>
        <label class="check"><input type="checkbox" name="after_hours" value="yes"> Available after hours</label>
      </div>
      <p class="kicker">Trades</p>
      <div class="chips">${trades}</div>
      <p class="kicker">Licence</p>
      <div class="grid-2">
        <label class="field">Licence type<input name="licence_type" required placeholder="plumbing_contractor"></label>
        <label class="field">Licence number<input name="licence_number" required></label>
        <label class="field">Licence expiry<input name="licence_expiry" type="date" required></label>
      </div>
      <p class="kicker">Public liability insurance</p>
      <div class="grid-2">
        <label class="field">Insurer<input name="insurance_provider" required></label>
        <label class="field">Policy number<input name="insurance_policy" required></label>
        <label class="field">Expiry<input name="insurance_expiry" type="date" required></label>
        <label class="field">Licence or insurance document<input name="document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"></label>
      </div>
      <p class="kicker">Suburbs you want work in</p>
      <div class="actions"><input id="suburb-input" placeholder="Type a suburb" aria-label="Suburb"><button class="ghost" type="button" id="add-suburb">Add suburb</button></div>
      <div class="chips" id="suburb-chips"></div>
      <div class="hp" hidden><input name="company_url" tabindex="-1" autocomplete="off"></div>
      <button class="primary" type="submit">Register</button>
      <p class="alert" id="reg-error" hidden></p>
    </form>
  </section>`);
  const suburbs = [];
  const chips = $("#suburb-chips");
  const draw = () => {
    chips.innerHTML = suburbs.map((suburb) => `<span class="chip">${esc(suburb)} <button type="button" data-remove="${esc(suburb)}">Remove</button></span>`).join("");
  };
  $("#add-suburb").onclick = () => {
    const value = $("#suburb-input").value.trim().replace(/\s+/g, " ");
    if (value && !suburbs.some((item) => item.toLowerCase() === value.toLowerCase())) suburbs.push(value);
    $("#suburb-input").value = "";
    draw();
  };
  chips.onclick = (event) => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    const index = suburbs.findIndex((item) => item === button.dataset.remove);
    if (index >= 0) suburbs.splice(index, 1);
    draw();
  };
  $("#reg").onsubmit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    for (const suburb of suburbs) data.append("suburbs", suburb);
    const { res, body } = await fetch("/api/register", { method: "POST", body: data }).then(async (response) => ({ res: response, body: await response.json() }));
    const alert = $("#reg-error");
    if (!res.ok) { alert.hidden = false; alert.textContent = body.error || "Could not register."; return; }
    const badge = (body.contractor?.badges || []).map((item) => item.label).join(", ");
    shell(`<section class="card"><img class="matt" src="/assets/brand/matt-cheer.svg" alt=""><h1>You’re on the list</h1><p>Status: <span class="badge self_registered_pending">${esc(badge)}</span></p><p class="lede">Agencies that cover your suburbs will see a “New contractor available in your area” card. You are not auto-dispatched until one of them, or the platform, verifies you.</p></section>`);
  };
}

function renderImport() {
  shell(`<section class="card"><h1>Day-one supplier import</h1>
    <p class="lede">Julia v1.2.0 CSV and agency spreadsheets such as the Platinum tracker. Preferred is not the same as confirmed use. Imported rows stay unverified.</p>
    <form id="csv"><label class="field">CSV file<input id="file" type="file" accept=".csv,text/csv"></label>
      <label class="field">Or paste CSV<textarea id="csv-text" rows="6" placeholder="business_name,phone,trade"></textarea></label>
      <button class="primary" type="submit">Preview columns</button></form>
    <div id="preview"></div>
    <h2>Quick add</h2>
    <form id="one" class="grid-2">
      <label class="field">Business name<input name="business_name" required></label>
      <label class="field">Contact<input name="contact_name"></label>
      <label class="field">Phone<input name="phone"></label>
      <label class="field">Email<input name="email" type="email"></label>
      <label class="field">Trade<input name="trade" placeholder="Plumber"></label>
      <label class="field">Suburbs<input name="suburbs" placeholder="Mandurah"></label>
      <label class="check"><input type="checkbox" name="is_preferred" value="yes"> Preferred (not usage confirmed)</label>
      <button class="primary" type="submit">Add contractor</button>
      <p class="alert" id="one-error" hidden></p>
    </form></section>`);
  let lastCsv = "";
  let mapping = null;
  $("#file").onchange = async () => {
    const file = $("#file").files[0];
    if (!file) return;
    $("#csv-text").value = await file.text();
  };
  $("#csv").onsubmit = async (event) => {
    event.preventDefault();
    lastCsv = $("#csv-text").value;
    const { data } = await getJson("/api/import/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv: lastCsv }) });
    mapping = data.suggested || {};
    const headers = data.headers || [];
    const fields = Object.keys(mapping);
    $("#preview").innerHTML = `<p class="kicker">${esc(data.format || "custom")} · ${esc(data.row_count || 0)} rows</p>
      <table><tr><th>Our field</th><th>Their column</th></tr>${fields.map((field) => `<tr><td>${esc(field)}</td><td><select data-field="${esc(field)}">${headers.map((header) => `<option ${header === mapping[field] ? "selected" : ""}>${esc(header)}</option>`).join("")}</select></td></tr>`).join("")}</table>
      <table><tr>${headers.map((header) => `<th>${esc(header)}</th>`).join("")}</tr>${(data.sample_rows || []).map((row) => `<tr>${headers.map((header) => `<td>${esc(row[header] || "")}</td>`).join("")}</tr>`).join("")}</table>
      <button class="primary" type="button" id="commit">Import rows</button><p class="alert" id="commit-error" hidden></p>`;
    $("#commit").onclick = async () => {
      const chosen = { ...mapping };
      $("#preview").querySelectorAll("select").forEach((select) => { chosen[select.dataset.field] = select.value; });
      const { res, data: saved } = await getJson("/api/import/commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv: lastCsv, mapping: chosen }) });
      const alert = $("#commit-error");
      alert.hidden = false;
      alert.textContent = res.ok ? `Imported ${saved.accepted}. Rejected ${saved.rejected?.length || 0}. Preferred and usage confirmed stay separate, and nobody was auto-dispatched.` : (saved.error || "Import failed.");
    };
  };
  $("#one").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const row = {
      business_name: form.business_name.value,
      contact_name: form.contact_name.value,
      phone: form.phone.value,
      email: form.email.value,
      trade: form.trade.value,
      suburbs: form.suburbs.value,
      is_preferred: form.is_preferred.checked ? "preferred" : "",
    };
    const { res, data } = await getJson("/api/import/commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ row }) });
    const alert = $("#one-error");
    alert.hidden = false;
    alert.textContent = res.ok ? "Added as unverified. Usage is not confirmed." : (data.error || "Could not add.");
  };
}

async function renderOffice() {
  shell(`<section class="card"><p>Loading office settings</p></section>`);
  const { data } = await getJson("/api/office-emergency?office=office_mandurah");
  const office = data.office || { id: "office_mandurah", after_hours_emergency_phone: { enabled: false, phone: "" }, emergency_contacts: [] };
  const contacts = office.emergency_contacts?.length ? office.emergency_contacts : [{ name: "", role: "", phone: "", email: "" }];
  const rows = contacts.map((contact, index) => contactRow(contact, index)).join("");
  shell(`<section class="card"><img class="matt" src="/assets/brand/matt-neutral.svg" alt=""><h1>${esc(office.name || "Office")} emergency contacts</h1>
    <p class="lede">This is for this office only, not the whole agency. Add at least one emergency contact before saving.</p>
    <form id="office">
      <input type="hidden" name="office_id" value="${esc(office.id)}">
      <label class="check"><input type="checkbox" name="enabled" ${office.after_hours_emergency_phone?.enabled ? "checked" : ""}> After-hours emergency phone line</label>
      <label class="field">After-hours phone number<input name="phone" value="${esc(office.after_hours_emergency_phone?.phone || "")}" placeholder="08 9555 0190"></label>
      <div id="contacts">${rows}</div>
      <div class="actions"><button class="ghost" type="button" id="add-contact">Add contact</button><button class="primary" type="submit">Save office</button></div>
      <p class="alert" id="office-error" hidden></p>
    </form></section>`);
  let count = contacts.length;
  $("#add-contact").onclick = () => {
    $("#contacts").insertAdjacentHTML("beforeend", contactRow({ name: "", role: "", phone: "", email: "" }, count));
    count += 1;
  };
  $("#office").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const names = [...form.querySelectorAll("[name=contact_name]")].map((input) => input.value);
    const emergency_contacts = names.map((_, index) => ({
      name: form.querySelectorAll("[name=contact_name]")[index].value,
      role: form.querySelectorAll("[name=contact_role]")[index].value,
      phone: form.querySelectorAll("[name=contact_phone]")[index].value,
      email: form.querySelectorAll("[name=contact_email]")[index].value,
    })).filter((contact) => contact.name || contact.role || contact.phone || contact.email);
    const { res, data: saved } = await getJson("/api/office-emergency", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        office_id: form.office_id.value,
        after_hours_emergency_phone: { enabled: form.enabled.checked, phone: form.phone.value },
        emergency_contacts,
      }),
    });
    const alert = $("#office-error");
    alert.hidden = false;
    alert.textContent = res.ok ? "Saved for this office." : (saved.error || "Could not save.");
  };
}

function contactRow(contact, index) {
  return `<div class="grid-2" data-contact="${index}">
    <label class="field">Name<input name="contact_name" value="${esc(contact.name)}"></label>
    <label class="field">Role<input name="contact_role" value="${esc(contact.role)}"></label>
    <label class="field">Phone<input name="contact_phone" value="${esc(contact.phone)}"></label>
    <label class="field">Email<input name="contact_email" type="email" value="${esc(contact.email)}"></label>
  </div>`;
}

if (view === "desk") renderDesk();
else if (view === "directory") renderDirectory();
else if (view === "register") renderRegister();
else if (view === "import") renderImport();
else if (view === "office") renderOffice();
