import { getStore } from "@netlify/blobs";

// Cada voto es una llave vacía: v/<suéter>/<dispositivo>
// Así no hay conflictos entre votos simultáneos y agregar fotos nunca toca los votos.
// Cierre de votaciones: 1 dic 2026, 5:00 pm hora de Honduras (UTC-6)
const CLOSES_AT = Date.parse("2026-12-01T17:00:00-06:00");
const ID_RE = /^c\d{2,3}$/;
const DEV_RE = /^[a-zA-Z0-9-]{16,64}$/;
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export default async (req) => {
  const store = getStore({ name: "votos-sueteres", consistency: "strong" });

  if (req.method === "GET") {
    const device = new URL(req.url).searchParams.get("device") || "";
    const counts = {};
    const mine = [];
    for await (const page of store.list({ prefix: "v/", paginate: true })) {
      for (const b of page.blobs) {
        const [, id, dev] = b.key.split("/");
        if (!ID_RE.test(id)) continue;
        counts[id] = (counts[id] || 0) + 1;
        if (device && dev === device) mine.push(id);
      }
    }
    return json({ counts, mine, now: Date.now(), closesAt: CLOSES_AT });
  }

  if (req.method === "POST") {
    if (Date.now() >= CLOSES_AT) return json({ error: "closed", closesAt: CLOSES_AT }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
    const { id, device, on } = body || {};
    if (!ID_RE.test(String(id)) || !DEV_RE.test(String(device))) return json({ error: "bad input" }, 400);
    const key = `v/${id}/${device}`;
    if (on) await store.set(key, "1");
    else await store.delete(key);
    return json({ ok: true });
  }

  return json({ error: "method" }, 405);
};

export const config = { path: "/api/votes" };
