import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createMemoryStore } from "./netlify/lib/memory-store.js";
import { createService } from "./netlify/lib/service.js";
import { loadDirectoryPayload } from "./netlify/lib/directory-loader.js";
import { handlePublic, isPublicAsset } from "./netlify/lib/public-http.js";

const root = join(import.meta.dirname, "..", "app");
const port = Number(process.env.PORT || 4173);
const origin = `http://127.0.0.1:${port}`;
const store = createMemoryStore();
const service = createService({
  store,
  secret: process.env.INTAKE_TOKEN_SECRET || randomBytes(24).toString("hex"),
  origin,
});
const sample = JSON.parse(await readFile(new URL("./fixtures/julia-v1.2.0.sample.json", import.meta.url), "utf8"));
await store.upsertDirectoryContractors(loadDirectoryPayload(sample).records);
await service.directory.registerContractor({
  business_name: "Example Self Registered Plumbing",
  contact_name: "Example Tradie",
  phone: "0400 900 201",
  email: "self.plumb@example-tradie.test",
  trades: ["Plumbing & gas"],
  suburbs: ["Mandurah"],
  after_hours: true,
  licence_type: "plumbing_contractor",
  licence_number: "EXAMPLE-SELF-1",
  licence_expiry: "2027-12-31",
  insurance_provider: "Example Mutual",
  insurance_policy: "EX-SELF-1",
  insurance_expiry: "2027-06-30",
});

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".json": "application/json" };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  if (url.pathname === "/api/me") {
    res.writeHead(401, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify({ error: "Sign in to continue." }));
    return;
  }
  if (url.pathname === "/favicon.ico") {
    res.writeHead(302, { location: "/assets/brand/favicon.svg" }).end();
    return;
  }
  if (isPublicAsset(url.pathname) || url.pathname.startsWith("/assets/")) {
    const file = normalize(join(root, url.pathname));
    if (!file.startsWith(root)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(body);
      return;
    } catch {
      res.writeHead(404).end("Not found");
      return;
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
  const response = await handlePublic(request, { service, origin, allowDemoOffice: true });
  if (!response) {
    res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    return;
  }
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Maintenance Mate listening on ${origin}`);
  console.log(`${origin}/p/example-mandurah-oak`);
  console.log(`${origin}/desk`);
  console.log(`${origin}/register`);
  console.log(`${origin}/directory`);
  console.log(`${origin}/import`);
  console.log(`${origin}/office`);
});
