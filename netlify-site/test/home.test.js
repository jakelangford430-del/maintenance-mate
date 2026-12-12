import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMemoryStore } from "../netlify/lib/memory-store.js";
import { createService } from "../netlify/lib/service.js";
import { handlePublic, isPublicAsset, isPublicPath } from "../netlify/lib/public-http.js";
import { SIGN_IN_HREF, homeDocument } from "../netlify/lib/home.js";

const origin = "http://example.test";
const service = createService({ store: createMemoryStore(), secret: "test-secret", origin });
const get = (path, init) => handlePublic(new Request(origin + path, init), { service, origin });

test("the public homepage is anonymous, 200, and carries the approved headline and the universal-link copy", async () => {
  assert.equal(isPublicPath("/"), true);
  const res = await get("/");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  const html = await res.text();
  assert.match(html, /No app for tenants\./);
  assert.match(html, /No chasing for you\./);
  assert.match(html, /Tenants open one link/);
  assert.match(html, /mobile number or address/);
  assert.match(html, /The tenant opens one link/);
  assert.match(html, /QR codes are optional|QR codes are an optional extra/);
  assert.doesNotMatch(html, /scans the QR code/);
  for (const card of ["Maintenance Matt, your AI assistant", "Your trades + our growing database", "Ready for your offshore VA team", "Real estate CRM summaries", "Emergency (P1) alerts", "No supplier grades", "Built around how your office works."]) {
    assert.ok(html.includes(card), card);
  }
});

test("homepage sign-in buttons go to the sign-in page for the concierge desk, fonts load from Google Fonts, and no link is a dead #", async () => {
  const html = homeDocument();
  assert.equal(SIGN_IN_HREF, "/login?next=/desk");
  assert.equal((html.match(/href="\/login\?next=\/desk"/g) || []).length, 3);
  assert.doesNotMatch(html, /href="#/);
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Bricolage\+Grotesque/);
  assert.match(html, /family=Manrope/);
  assert.match(html, /family=JetBrains\+Mono/);
  for (const href of ["/privacy", "/terms", "/contact"]) assert.ok(html.includes('href="' + href + '"'), href);
  const css = readFileSync(new URL("../../app/assets/home/home.css", import.meta.url), "utf8");
  assert.match(css, /\.btn-primary\{background:var\(--mm-orange\);color:var\(--mm-navy\)/);
  const tokens = readFileSync(new URL("../../app/assets/home/tokens.css", import.meta.url), "utf8");
  assert.match(tokens, /--mm-navy: #0F1B3D/);
  assert.match(tokens, /--mm-orange: #FF6B3D/);
});

test("privacy, terms and contact are real pages and the homepage assets are public", async () => {
  for (const path of ["/privacy", "/terms", "/contact"]) {
    assert.equal(isPublicPath(path), true);
    const res = await get(path);
    assert.equal(res.status, 200, path);
    assert.match(await res.text(), /Maintenance Mate/);
  }
  assert.match(await (await get("/contact")).text(), /mailto:/);
  for (const asset of ["tokens.css", "home.css", "icons.js", "home.js"]) assert.equal(isPublicAsset("/assets/home/" + asset), true);
});

test("staff pages and staff APIs are not part of the public site", async () => {
  for (const path of ["/desk", "/directory", "/import", "/office", "/director.html", "/index.html", "/api/directory", "/api/concierge", "/api/office-emergency", "/api/jobs", "/api/import/commit"]) {
    assert.equal(isPublicPath(path), false, path);
    const res = await get(path);
    assert.ok(res === null || res.status === 401, path + " must be unreachable anonymously");
  }
  assert.equal(await get("/", { method: "POST", body: "x" }), null);
});

test("the edge function serves / publicly, keeps /desk behind sign-in, and sends sign-in on to the desk", async () => {
  process.env.SESSION_SECRET = "test-session-secret";
  process.env.INTAKE_TOKEN_SECRET = "test-intake-secret";
  process.env.PORTAL_USERS = JSON.stringify({ "staff@example.test": "pbkdf2$1000$c2FsdHNhbHQ$bm90LWEtcmVhbC1oYXNo" });
  const { default: edge } = await import("../netlify/edge-functions/auth.js");
  const ctx = { next: async () => new Response("static", { status: 200 }), ip: "127.0.0.1" };
  const run = (path, init) => edge(new Request(origin + path, init), ctx);
  const home = await run("/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /No app for tenants\./);
  for (const path of ["/desk", "/directory", "/import", "/office", "/director.html", "/index.html"]) {
    const res = await run(path);
    assert.equal(res.status, 401, path);
    const body = await res.text();
    assert.match(body, /Sign in/, path);
  }
  const deskGate = await (await run("/desk")).text();
  assert.match(deskGate, /name="next" value="\/desk"/);
  for (const path of ["/api/directory", "/api/jobs", "/api/concierge"]) assert.equal((await run(path)).status, 401, path);
  const login = await run("/login?next=/desk");
  assert.equal(login.status, 200);
  assert.match(await login.text(), /name="next" value="\/desk"/);
  const hostile = await run("/login?next=https://evil.example/");
  assert.doesNotMatch(await hostile.text(), /evil\.example/);
  const bad = new FormData();
  bad.set("email", "staff@example.test");
  bad.set("password", "wrong");
  bad.set("next", "/desk");
  const failed = await run("/login", { method: "POST", body: bad });
  assert.equal(failed.status, 401);
  assert.match(await failed.text(), /name="next" value="\/desk"/);
  for (const path of ["/register", "/qr", "/report", "/p/example-mandurah-oak"]) assert.equal((await run(path)).status, 200, path);
  process.env.PORTAL_PM_PIN_HASH = "pbkdf2$1$c2FsdA$aGFzaA";
  process.env.PORTAL_ADMINS = "";
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const sign = async (user) => {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(process.env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${user}|${exp}`))))).replace(/=+$/, "");
    return `pp_session=${encodeURIComponent(`${user}|${exp}|${sig}`)}`;
  };
  const pm = await sign("pm:Sample Manager");
  const workspace = await run("/pm.html", { headers: { cookie: pm } });
  assert.equal(workspace.status, 302);
  assert.match(workspace.headers.get("location") || "", /pm=Sample(%20|\+)Manager/);
  assert.equal((await run("/api/join-review", { headers: { cookie: pm } })).status, 403);
  assert.equal((await run("/directory.html", { headers: { cookie: pm } })).status, 200);
  const staff = await sign("staff@example.test");
  assert.equal((await (await run("/api/me", { headers: { cookie: staff } })).json()).admin, false);
  process.env.PORTAL_ADMINS = "staff@example.test";
  assert.equal((await (await run("/api/me", { headers: { cookie: staff } })).json()).admin, true);
});

test("the edge bundle only imports from inside netlify-site and the browser trade list matches the canonical one", () => {
  for (const file of ["netlify/lib/trades.js", "netlify/lib/dispatch.js", "netlify/lib/service.js", "netlify/lib/home.js"]) {
    assert.doesNotMatch(readFileSync(new URL("../" + file, import.meta.url), "utf8"), /from "\.\.\/\.\.\/\.\.\//, file);
  }
  const canonical = readFileSync(new URL("../netlify/lib/trades.js", import.meta.url), "utf8");
  const browser = readFileSync(new URL("../../app/assets/trades.js", import.meta.url), "utf8");
  assert.equal(browser, canonical);
});
