// Backend for the trip pages under /trips/: shared bills + AI receipt reading.
// Routes: /api/trips/<slug>/entries, /entries/<id>, /receipts/<id>, /read-receipt
// Cloudflare Worker + one Durable Object (strongly consistent storage, free plan OK).
import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";

const CATEGORIES = ["Airbnb", "Car rental", "Gas", "Lift tickets", "Gear rental", "Groceries", "Dinner & food", "Parking", "Other"];
const MAX_IMAGE_B64 = 1_800_000; // ~1.3 MB JPEG; the page shrinks photos to 1600px first

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/trips\/([a-z0-9-]{1,40})(\/.*)$/);
    if (!m) return json({ error: "Not found" }, 404, cors);
    const slug = m[1], rest = m[2];

    const code = request.headers.get("X-Trip-Code") || url.searchParams.get("code") || "";
    const expected = tripCode(env, slug);
    if (!expected || !timingSafeEqual(code, expected)) {
      return json({ error: "Wrong trip code" }, 401, cors);
    }

    try {
      if (rest === "/read-receipt" && request.method === "POST") {
        const body = await request.json();
        return json(await readReceipt(env, body), 200, cors);
      }
      // Everything else is storage: each trip has its own Trip object.
      const stub = env.TRIP.get(env.TRIP.idFromName("trip:" + slug));
      const inner = new URL(request.url);
      inner.pathname = rest;
      const res = await stub.fetch(new Request(inner, request));
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
      return out;
    } catch (e) {
      return json({ error: e.message || "Server error" }, e.status || 500, cors);
    }
  }
};

export class Trip extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const store = this.ctx.storage;
    const parts = ["api"].concat(url.pathname.split("/").filter(Boolean)); // ["api", "entries", id?]

    if (parts[1] === "entries" && request.method === "GET" && parts.length === 2) {
      const map = await store.list({ prefix: "entry:" });
      return json({ entries: Array.from(map.values()) });
    }

    if (parts[1] === "entries" && request.method === "POST" && parts.length === 2) {
      const body = await request.json();
      const entry = validateEntry(body.entry);
      entry.id = crypto.randomUUID();
      entry.createdAt = new Date().toISOString();
      if (body.image && typeof body.image.data === "string") {
        if (body.image.data.length > MAX_IMAGE_B64) return json({ error: "Photo is too large" }, 413);
        entry.hasReceipt = true;
        await store.put("receipt:" + entry.id, { data: body.image.data, mediaType: safeMediaType(body.image.mediaType) });
      }
      await store.put("entry:" + entry.id, entry);
      return json({ entry });
    }

    if (parts[1] === "entries" && request.method === "DELETE" && parts.length === 3) {
      await store.delete(["entry:" + parts[2], "receipt:" + parts[2]]);
      return json({ ok: true });
    }

    if (parts[1] === "receipts" && request.method === "GET" && parts.length === 3) {
      const r = await store.get("receipt:" + parts[2]);
      if (!r) return json({ error: "No receipt" }, 404);
      const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
      return new Response(bytes, { headers: { "Content-Type": r.mediaType, "Cache-Control": "private, max-age=3600" } });
    }

    return json({ error: "Not found" }, 404);
  }
}

function validateEntry(e) {
  if (!e || typeof e !== "object") throw httpError(400, "Missing entry");
  const amountCents = Number(e.amountCents);
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 10_000_000) throw httpError(400, "Bad amount");
  const id = (s) => typeof s === "string" && /^[a-z0-9_-]{1,32}$/i.test(s);
  const base = { amountCents, date: str(e.date, 10), createdBy: id(e.createdBy) ? e.createdBy : null };
  if (e.type === "payment") {
    if (!id(e.from) || !id(e.to) || e.from === e.to) throw httpError(400, "Bad payment");
    return { type: "payment", from: e.from, to: e.to, ...base };
  }
  if (!id(e.paidBy) || !Array.isArray(e.participants) || !e.participants.length || !e.participants.every(id)) {
    throw httpError(400, "Bad bill");
  }
  return {
    type: "bill",
    title: str(e.title, 80) || "Bill",
    category: CATEGORIES.includes(e.category) ? e.category : "Other",
    paidBy: e.paidBy,
    participants: Array.from(new Set(e.participants)),
    ...base
  };
}

async function readReceipt(env, body) {
  if (!body || typeof body.data !== "string" || !body.data) throw httpError(400, "Missing photo");
  if (body.data.length > MAX_IMAGE_B64) throw httpError(413, "Photo is too large");

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            readable: { type: "boolean", description: "false if this is not a receipt/invoice or the total can't be read" },
            merchant: { type: "string", description: "Short name of the store or service, e.g. 'Airbnb', 'Hertz', 'Smith's Groceries'" },
            total: { type: ["number", "null"], description: "Final amount actually charged, including tax and tip" },
            currency: { type: "string", description: "ISO code, e.g. USD" },
            date: { type: "string", description: "YYYY-MM-DD, or empty if not shown" },
            category: { type: "string", enum: CATEGORIES }
          },
          required: ["readable", "merchant", "total", "currency", "date", "category"],
          additionalProperties: false
        }
      }
    },
    system: "You read receipts for friends splitting costs on a ski trip. Report the final total that was charged (after tax, tip and discounts), not a subtotal. If there are several totals, pick the amount paid. Pick the closest category.",
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: safeMediaType(body.mediaType), data: body.data } },
        { type: "text", text: "Read this receipt." }
      ]
    }]
  });

  if (response.stop_reason === "refusal") {
    return { readable: false, merchant: "", total: null, currency: "USD", date: "", category: "Other" };
  }
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const r = JSON.parse(text);
  return {
    readable: !!r.readable,
    merchant: str(r.merchant, 80),
    total: typeof r.total === "number" && r.total > 0 ? Math.round(r.total * 100) / 100 : null,
    currency: str(r.currency, 3).toUpperCase() || "USD",
    date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : "",
    category: CATEGORIES.includes(r.category) ? r.category : "Other"
  };
}

// TRIP_CODES (JSON secret) gives each trip its own code: {"snowboard-2027": "..."}.
// TRIP_CODE is the fallback code for any trip not listed there.
function tripCode(env, slug) {
  try {
    const map = env.TRIP_CODES ? JSON.parse(env.TRIP_CODES) : {};
    if (typeof map[slug] === "string" && map[slug]) return map[slug];
  } catch (e) { /* bad JSON: fall back */ }
  return env.TRIP_CODE || "";
}

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Trip-Code",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}

function safeMediaType(t) {
  return ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(t) ? t : "image/jpeg";
}
function str(s, max) { return typeof s === "string" ? s.trim().slice(0, max) : ""; }
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
}
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
