import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createMemoryStore } from "./netlify/lib/memory-store.js";
import { createService } from "./netlify/lib/service.js";
import { handlePublic, isPublicAsset } from "./netlify/lib/public-http.js";

const root = join(import.meta.dirname, "..", "app");
const port = Number(process.env.PORT || 4173);
const origin = `http://127.0.0.1:${port}`;
const service = createService({
  store: createMemoryStore(),
  secret: process.env.INTAKE_TOKEN_SECRET || "example-intake-secret",
  origin,
});

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".json": "application/json" };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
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
  console.log(`Slice 1 listening on ${origin}`);
  console.log(`${origin}/p/example-mandurah-oak`);
  console.log(`${origin}/qr`);
});
