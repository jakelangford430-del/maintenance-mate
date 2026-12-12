import { intakeDocument, qrDocument, respondDocument, statusDocument } from "./pages.js";
import { qrSvg } from "./qr.js";
import { clientIp, rateLimit } from "./rate-limit.js";
import { canDownloadJobPack } from "./scope.js";
import { forTenant } from "./service.js";
import { handleSlice2 } from "./slice2-http.js";
import { contactDocument, homeDocument, privacyDocument, termsDocument } from "./home.js";

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...headers },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex" },
  });
}

async function readBody(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const data = await request.json().catch(() => null);
    return data && typeof data === "object" ? data : null;
  }
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData();
    const photos = [];
    for (const file of form.getAll("photos")) {
      if (!file || typeof file === "string" || !file.size) continue;
      photos.push({ name: file.name, type: file.type, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()) });
    }
    const voiceFile = form.get("voice");
    let voice = null;
    if (voiceFile && typeof voiceFile !== "string" && voiceFile.size) {
      voice = {
        name: voiceFile.name,
        type: voiceFile.type,
        size: voiceFile.size,
        bytes: new Uint8Array(await voiceFile.arrayBuffer()),
        transcript: String(form.get("transcript") || ""),
      };
    }
    return {
      property: form.get("property"),
      description: form.get("description"),
      access_notes: form.get("access_notes"),
      location: form.get("location"),
      urgency: form.get("urgency"),
      tenant_name: form.get("tenant_name"),
      tenant_contact: form.get("tenant_contact"),
      website: form.get("website"),
      transcript: form.get("transcript"),
      photos,
      voice,
    };
  }
  return null;
}

/** The anonymous marketing homepage and its legal/contact pages. Everything else stays behind sign-in or its own public flow. */
const PUBLIC_SITE_PAGES = { "/": homeDocument, "/privacy": privacyDocument, "/terms": termsDocument, "/contact": contactDocument };

export function propertyTokenFromPath(pathname, searchParams) {
  if (pathname.startsWith("/p/")) {
    const slug = decodeURIComponent(pathname.slice(3).replace(/\/+$/, ""));
    return slug || "";
  }
  return searchParams.get("property") || "";
}

function limited(request, ip, key, limit) {
  const hit = rateLimit({ key: `${key}:${clientIp(request, ip)}`, limit, windowMs: 60 * 60 * 1000 });
  if (hit.ok) return null;
  return json({ error: "Too many requests. Try again in an hour." }, 429, { "retry-after": String(hit.retryAfter) });
}

export async function handlePublic(request, { service, origin, allowDemoOffice = false, actor = null, ip = null }) {
  const early = await handleSlice2(request, { service, actor, allowDemo: allowDemoOffice, ip });
  if (early) return early;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if ((request.method === "GET" || request.method === "HEAD") && PUBLIC_SITE_PAGES[path]) return html(PUBLIC_SITE_PAGES[path]());
  if (path === "/report" || path.startsWith("/p/")) return html(intakeDocument());
  if (path === "/respond") return html(respondDocument());
  if (path === "/job") return html(statusDocument());
  if (path === "/qr") return html(qrDocument());
  if (allowDemoOffice && path === "/dev/office") {
    const office = url.searchParams.get("office") || "office_mandurah";
    return new Response(null, {
      status: 302,
      headers: { location: "/qr", "set-cookie": `mm_demo_office=${encodeURIComponent(office)}; Path=/; SameSite=Lax` },
    });
  }
  if (path === "/api/intake/properties" && request.method === "GET") {
    return json({ properties: await service.listExampleProperties(), onboarding: true });
  }
  if (path === "/api/intake/property" && request.method === "GET") {
    const result = await service.getProperty(propertyTokenFromPath(path, url.searchParams) || url.searchParams.get("property"));
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }
  if (path === "/api/intake/qr" && request.method === "GET") {
    const token = url.searchParams.get("property") || "";
    const property = await service.getProperty(token);
    if (!property.ok) return json({ error: property.error }, property.status);
    const link = `${origin}/p/${encodeURIComponent(property.property.slug)}`;
    const svg = qrSvg(link);
    if (url.searchParams.get("format") === "svg") {
      return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "private, no-store" } });
    }
    return json({ url: link, svg, label: property.property.label, address: property.property.address });
  }
  if (path === "/api/intake/file" && request.method === "GET") {
    const blocked = limited(request, ip, "file", 120);
    if (blocked) return blocked;
    const file = await service.fileForToken(url.searchParams.get("key") || "", url.searchParams.get("token") || "");
    if (!file) return json({ error: "That file was not found." }, 404);
    return new Response(file.bytes, { headers: { "content-type": file.mime || "application/octet-stream", "cache-control": "private, no-store" } });
  }
  if (path === "/api/intake" && request.method === "POST") {
    const blocked = limited(request, ip, "intake", 8);
    if (blocked) return blocked;
    const body = await readBody(request);
    if (!body) return json({ error: "Send the report as a form or JSON." }, 400);
    if (!body.property) body.property = url.searchParams.get("property") || "";
    const result = await service.submit(body);
    if (!result.ok) return json({ error: result.error }, result.status || 400);
    return json(forTenant(result), result.honeypot ? 200 : 201);
  }
  if (path === "/api/respond" && request.method === "GET") {
    const result = await service.getTradieJob(url.searchParams.get("token") || "");
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }
  if (path === "/api/respond" && request.method === "POST") {
    const blocked = limited(request, ip, "respond", 30);
    if (blocked) return blocked;
    const body = await readBody(request);
    if (!body) return json({ error: "Send the response as JSON." }, 400);
    const result = await service.respond(url.searchParams.get("token") || body.token || "", body);
    if (!result.ok) return json({ error: result.error }, result.status);
    const safe = forTenant(result);
    safe.dispatch = null;
    return json(safe);
  }
  if (path === "/api/job" && request.method === "GET") {
    const result = await service.getJob(url.searchParams.get("token") || "");
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }
  if (path === "/api/job-pack" && request.method === "GET") {
    const who = actor || (allowDemoOffice ? demoActor(request) : null);
    return jobPackResponse(url.searchParams.get("ref") || "", who, service);
  }
  return null;
}

function demoActor(request) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)mm_demo_office=([^;]+)/);
  if (!match) return null;
  const officeId = decodeURIComponent(match[1]);
  if (!officeId.startsWith("office_")) return null;
  return { role: "pm", name: "Example demo", officeId };
}

export async function jobPackResponse(ref, actor, service) {
  if (!actor) return json({ error: "Sign in to download a job pack." }, 401);
  const pack = await service.jobPack(ref, actor);
  if (!pack.ok) return json({ error: pack.error }, pack.status);
  if (!canDownloadJobPack(actor, { office_id: pack.manifest.office_id })) return json({ error: "That report was not found." }, 404);
  return new Response(pack.zip, {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${pack.filename}"`,
      "cache-control": "private, no-store",
    },
  });
}

export async function handleAuthedSlice(request, actor, service) {
  const early = await handleSlice2(request, { service, actor, allowDemo: false });
  if (early) return early;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/api/job-pack" && request.method === "GET") {
    return jobPackResponse(url.searchParams.get("ref") || "", actor, service);
  }
  return null;
}

export function isPublicPath(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === "/" || path === "/privacy" || path === "/terms" || path === "/contact"
    || path === "/report" || path.startsWith("/p/") || path === "/respond" || path === "/job" || path === "/qr"
    || path === "/register" || path === "/api/register" || path === "/api/register/suburbs" || path === "/api/trades"
    || path.startsWith("/api/intake") || path === "/api/respond" || path === "/api/job";
}

export function isPublicAsset(pathname) {
  return pathname === "/assets/tokens.css" || pathname.startsWith("/assets/home/") || pathname === "/assets/intake.css" || pathname === "/assets/intake.js"
    || pathname === "/assets/desk.css" || pathname === "/assets/desk.js" || pathname === "/assets/trades.js"
    || pathname.startsWith("/assets/brand/");
}
