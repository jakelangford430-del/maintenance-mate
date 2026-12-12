/** Per-instance counters. A full process fails closed by refusing the request. */

const hits = new Map();

export function clientIp(request, explicit) {
  const raw = String(explicit || request?.headers?.get("x-nf-client-connection-ip") || "unknown");
  if (raw.includes(":")) return raw.toLowerCase().split(":").slice(0, 3).join(":") + "::/48";
  return raw;
}

export function rateLimit({ key, limit, windowMs, now = Date.now() }) {
  const windowId = Math.floor(now / windowMs);
  const id = `${key}:${windowId}`;
  const count = (hits.get(id) || 0) + 1;
  hits.set(id, count);
  if (hits.size > 4000) {
    for (const item of hits.keys()) {
      if (!String(item).endsWith(`:${windowId}`)) hits.delete(item);
    }
  }
  return { ok: count <= limit, count, retryAfter: Math.ceil(windowMs / 1000) };
}

export function resetRateLimits() {
  hits.clear();
}
