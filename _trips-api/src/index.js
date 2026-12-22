// Backend for the trip pages under /trips/: shared bills + AI receipt reading.
// Routes: /api/trips/<slug>/entries, /entries/<id>, /receipts/<id>, /read-receipt,
//         /flights, /flights/<id>, /read-flight, /setup (trip details; PUT needs ADMIN_CODE),
//         /car-moves (people switching cars themselves)
//         /car-drivers (who drives each car, picked on the page)
//         /extras, /bags, /car-type, /lodging, /drive, /read-lodging (luggage check and drive time to return the car)
// Cloudflare Worker + one Durable Object (strongly consistent storage, free plan OK).
import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";

const CATEGORIES = ["Airbnb", "Car rental", "Gas", "Dinner", "Lunch", "Groceries", "Lift tickets", "Gear rental", "Parking", "Dinner & food", "Other"];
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
    const isAdminWrite = rest === "/setup" && request.method === "PUT";
    if (isAdminWrite) {
      const admin = request.headers.get("X-Admin-Code") || "";
      if (!env.ADMIN_CODE || !timingSafeEqual(admin, env.ADMIN_CODE)) return json({ error: "Wrong admin code" }, 401, cors);
    } else if (request.method === "GET" && env.ADMIN_CODE && request.headers.get("X-Admin-Code")) {
      // The admin code can also read (used to copy the trip into the ReceiptFam app).
      if (!timingSafeEqual(request.headers.get("X-Admin-Code"), env.ADMIN_CODE)) return json({ error: "Wrong admin code" }, 401, cors);
    } else if (!expected || !timingSafeEqual(code, expected)) {
      return json({ error: "Wrong trip code" }, 401, cors);
    }

    try {
      if (rest === "/read-receipt" && request.method === "POST") {
        const body = await request.json();
        return json(await readReceipt(env, body), 200, cors);
      }
      if (rest === "/read-flight" && request.method === "POST") {
        const body = await request.json();
        return json(await readFlight(env, body), 200, cors);
      }
      if (rest === "/read-lodging" && request.method === "POST") {
        const body = await request.json();
        return json(await readLodging(env, body), 200, cors);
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

    // Trip details (people, photos, rooms, cars, flights): private, so they live here, not on the public page.
    if (parts[1] === "setup" && parts.length === 2 && request.method === "GET") {
      const setup = await store.get("setup");
      if (!setup) return json({ error: "Trip details haven't been uploaded yet" }, 404);
      return json({ setup });
    }
    if (parts[1] === "setup" && parts.length === 2 && request.method === "PUT") {
      const text = await request.text();
      if (text.length > 1_500_000) return json({ error: "Setup is too large" }, 413);
      const setup = JSON.parse(text);
      if (!setup || !Array.isArray(setup.people) || !setup.people.length) return json({ error: "Setup needs a people list" }, 400);
      await store.put("setup", setup);
      return json({ ok: true, people: setup.people.length });
    }

    // Car switches: people move themselves between cars. Stored apart from setup, so a new setup upload keeps them.
    if (parts[1] === "car-moves" && parts.length === 2 && request.method === "GET") {
      return json({ moves: (await store.get("carmoves")) || {} });
    }
    if (parts[1] === "car-moves" && parts.length === 2 && request.method === "POST") {
      const body = await request.json();
      const setup = await store.get("setup");
      const cars = (setup && Array.isArray(setup.cars)) ? setup.cars : [];
      const person = String(body && body.person || ""), to = String(body && body.to || "");
      const target = cars.find((c) => c.name === to);
      if (!target) return json({ error: "No such car" }, 400);
      const moves = (await store.get("carmoves")) || {};
      const carOf = (id) => moves[id] || (cars.find((c) => (c.people || []).includes(id)) || {}).name;
      if (!carOf(person)) return json({ error: "Only people riding in our cars can switch" }, 400);
      const riders = new Set();
      for (const c of cars) for (const id of c.people || []) riders.add(id);
      const count = Array.from(riders).filter((id) => id !== person && carOf(id) === to).length;
      const seats = Math.max(Number(target.seats) || 5, (target.people || []).length);
      if (count + 1 > seats) return json({ error: to + " is full" }, 409);
      const original = (cars.find((c) => (c.people || []).includes(person)) || {}).name;
      if (to === original) delete moves[person]; else moves[person] = to;
      await store.put("carmoves", moves);
      return json({ moves });
    }

    // Drivers: anyone on the trip can pick who drives a car, from the people riding in it. Stored apart from setup.
    if (parts[1] === "car-drivers" && parts.length === 2 && request.method === "GET") {
      return json({ drivers: (await store.get("cardrivers")) || {} });
    }
    if (parts[1] === "car-drivers" && parts.length === 2 && request.method === "POST") {
      const body = await request.json();
      const setup = await store.get("setup");
      const cars = (setup && Array.isArray(setup.cars)) ? setup.cars : [];
      const car = String(body && body.car || ""), driver = String(body && body.driver || "");
      if (!cars.find((c) => c.name === car)) return json({ error: "No such car" }, 400);
      const moves = (await store.get("carmoves")) || {};
      const carOf = (id) => moves[id] || (cars.find((c) => (c.people || []).includes(id)) || {}).name;
      if (driver && carOf(driver) !== car) return json({ error: "The driver has to be riding in " + car }, 400);
      const drivers = (await store.get("cardrivers")) || {};
      if (driver) drivers[car] = driver; else drivers[car] = "";
      await store.put("cardrivers", drivers);
      return json({ drivers });
    }

    // Luggage and lodging: bags per person, car type per car, where we stay and the drive to each car's return spot.
    if (parts[1] === "extras" && parts.length === 2 && request.method === "GET") {
      return json({ bags: (await store.get("bags")) || {}, carTypes: (await store.get("cartypes")) || {}, lodging: (await store.get("lodging")) || null });
    }
    if (parts[1] === "bags" && parts.length === 2 && request.method === "POST") {
      const body = await request.json();
      const setup = (await store.get("setup")) || {};
      const person = String(body && body.person || "");
      if (!(setup.people || []).some((p) => p.id === person)) return json({ error: "Unknown person" }, 400);
      const n = (v) => { const x = Number(v); if (!Number.isInteger(x) || x < 0 || x > 6) throw httpError(400, "Bags must be 0 to 6"); return x; };
      const bags = (await store.get("bags")) || {};
      bags[person] = { ski: n(body.ski), suitcases: n(body.suitcases) };
      await store.put("bags", bags);
      return json({ bags });
    }
    if (parts[1] === "car-type" && parts.length === 2 && request.method === "POST") {
      const body = await request.json();
      const setup = (await store.get("setup")) || {};
      const car = String(body && body.car || ""), type = String(body && body.body || "");
      if (!(setup.cars || []).some((c) => c.name === car)) return json({ error: "No such car" }, 400);
      if (type && !CAR_BODIES.includes(type)) return json({ error: "Unknown car type" }, 400);
      const types = (await store.get("cartypes")) || {};
      if (type) types[car] = type; else delete types[car];
      await store.put("cartypes", types);
      return json({ carTypes: types });
    }
    if (parts[1] === "lodging" && parts.length === 2 && request.method === "POST") {
      const body = await request.json();
      const address = String(body && body.address || "").trim().slice(0, 300);
      const old = (await store.get("lodging")) || { drive: {} };
      const lodging = { address, updatedAt: new Date().toISOString(), drive: {}, pickupDrive: {}, returns: old.returns || {} };
      // Keep drive times people typed themselves; work out the rest.
      for (const [car, d] of Object.entries(old.drive || {})) if (d && d.manual) lodging.drive[car] = d;
      if (address) {
        const setup = (await store.get("setup")) || {};
        const from = await geocode(address);
        for (const c of setup.cars || []) {
          if (lodging.drive[c.name]) continue;
          const place = rentalPlace(c.dropoff);
          const to = place ? await geocodePlace(place) : null;
          const minutes = from && to ? await driveMinutes(from, to) : null;
          lodging.drive[c.name] = { minutes, manual: false, to: place || "" };
        }
        // Drive from each car's pick-up spot to where we stay.
        for (const c of setup.cars || []) {
          const place = rentalPlace(c.pickup);
          const at = place ? await geocodePlace(place) : null;
          lodging.pickupDrive[c.name] = { minutes: from && at ? await driveMinutes(at, from) : null, from: place || "" };
        }
      }
      await store.put("lodging", lodging);
      return json({ lodging });
    }
    if (parts[1] === "drive" && parts.length === 2 && request.method === "POST") {
      const body = await request.json();
      const setup = (await store.get("setup")) || {};
      const car = String(body && body.car || "");
      if (!(setup.cars || []).some((c) => c.name === car)) return json({ error: "No such car" }, 400);
      const lodging = (await store.get("lodging")) || { address: "", drive: {} };
      lodging.drive = lodging.drive || {};
      lodging.returns = lodging.returns || {};
      if (body && "minutes" in body) {
        const m = body.minutes;
        if (m === null || m === "") delete lodging.drive[car];
        else {
          const x = Number(m);
          if (!Number.isInteger(x) || x < 0 || x > 600) return json({ error: "Minutes must be 0 to 600" }, 400);
          lodging.drive[car] = { minutes: x, manual: true, to: (lodging.drive[car] || {}).to || "" };
        }
      }
      if (body && "returnAt" in body) {
        const r = String(body.returnAt || "");
        if (!r) delete lodging.returns[car];
        else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r)) return json({ error: "Return time must be HH:MM" }, 400);
        else lodging.returns[car] = r;
      }
      await store.put("lodging", lodging);
      return json({ lodging });
    }

    // Flights: one record per upload. The screenshot itself is never stored (it has legal names).
    if (parts[1] === "flights" && request.method === "GET" && parts.length === 2) {
      const map = await store.list({ prefix: "flight:" });
      return json({ flights: Array.from(map.values()) });
    }

    if (parts[1] === "flights" && request.method === "POST" && parts.length === 2) {
      const f = validateFlight(await request.json());
      f.id = crypto.randomUUID();
      f.createdAt = new Date().toISOString();
      await store.put("flight:" + f.id, f);
      return json({ flight: f });
    }

    if (parts[1] === "flights" && request.method === "DELETE" && parts.length === 3) {
      await store.delete("flight:" + parts[2]);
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

function validateLeg(l) {
  if (!l || typeof l !== "object" || l.present === false) return null;
  const leg = {
    flight: str(l.flight, 40),
    from: str(l.from, 60),
    to: str(l.to, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(l.date) ? l.date : "",
    depart: str(l.depart, 12),
    arrive: str(l.arrive, 12),
    via: str(l.via, 40)
  };
  return leg.flight || leg.date ? leg : null;
}

function validateFlight(f) {
  const id = (s) => typeof s === "string" && /^[a-z0-9_-]{1,32}$/i.test(s);
  if (!f || !Array.isArray(f.people) || !f.people.length || !f.people.every(id)) throw httpError(400, "Pick who is on this flight");
  const out = validateLeg(f.out), back = validateLeg(f.back);
  if (!out && !back) throw httpError(400, "Missing flight details");
  return { people: Array.from(new Set(f.people)), out, back, createdBy: id(f.createdBy) ? f.createdBy : null };
}

const LEG_SCHEMA = {
  type: "object",
  properties: {
    present: { type: "boolean", description: "false if this trip isn't shown; then leave the other fields empty" },
    flight: { type: "string", description: "Flight number(s) only, e.g. '3970' or '2657 + 1585' for connections. No airline name." },
    from: { type: "string", description: "Departure city and airport code, e.g. 'Chicago Midway (MDW)'" },
    to: { type: "string", description: "Final arrival city and airport code, e.g. 'Salt Lake City (SLC)'" },
    date: { type: "string", description: "Departure date as YYYY-MM-DD" },
    depart: { type: "string", description: "Local departure time, e.g. '10:05 AM'" },
    arrive: { type: "string", description: "Local arrival time at the final airport, e.g. '12:40 PM'" },
    via: { type: "string", description: "Connection airport codes, e.g. 'DEN', or empty if nonstop" }
  },
  required: ["present", "flight", "from", "to", "date", "depart", "arrive", "via"],
  additionalProperties: false
};

async function readFlight(env, body) {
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
            readable: { type: "boolean", description: "false if this is not a flight itinerary or boarding pass" },
            out: { ...LEG_SCHEMA, description: "The first (outbound) trip" },
            back: { ...LEG_SCHEMA, description: "The return trip" },
            passengerCount: { type: "integer", description: "How many passengers are listed" }
          },
          required: ["readable", "out", "back", "passengerCount"],
          additionalProperties: false
        }
      }
    },
    system: "You read flight itinerary screenshots for friends planning a trip. Extract only flight numbers, airports, dates and local times. Never output passenger names, confirmation codes or seat numbers. If the year isn't shown, assume the next upcoming occurrence of that date.",
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: safeMediaType(body.mediaType), data: body.data } },
        { type: "text", text: "Read this flight itinerary." }
      ]
    }]
  });
  if (response.stop_reason === "refusal") return { readable: false, out: null, back: null, passengerCount: 0 };
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const r = JSON.parse(text);
  return {
    readable: !!r.readable,
    out: validateLeg(r.out),
    back: validateLeg(r.back),
    passengerCount: Number.isInteger(r.passengerCount) ? r.passengerCount : 0
  };
}


// ---------- Drive time (OpenStreetMap: Nominatim to find places, OSRM for the drive) ----------
const CAR_BODIES = ["sedan", "compact", "suv", "large_suv", "minivan", "pickup", "van", "coupe", "convertible", "wagon", "ev"];
const OSM_HEADERS = { "User-Agent": "snowboard-trip-site/1.0 (trip planner)", "Accept-Language": "en" };
// "Mon Jan 25 2:00 PM · Avis, SLC airport" -> "Avis, SLC airport"
function rentalPlace(text) {
  const parts = String(text || "").split(" · ");
  return (parts.length > 1 ? parts.slice(1).join(" · ") : parts[0] || "").trim();
}
async function geocode(q) {
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q), { headers: OSM_HEADERS });
    if (!r.ok) return null;
    const a = await r.json();
    return a && a[0] ? { lat: Number(a[0].lat), lon: Number(a[0].lon) } : null;
  } catch { return null; }
}
// Rental desks are often written like "Avis, Salt Lake City airport (SLC)": try the text, then the airport.
async function geocodePlace(place) {
  const code = /\(([A-Z]{3})\)/.exec(place) || /\b([A-Z]{3})\b(?=[^a-z]*airport)/i.exec(place) || /\b([A-Z]{3}) airport/i.exec(place);
  const tries = [place.replace(/\([A-Z]{3}\)/g, "").trim()];
  if (code) tries.push(code[1].toUpperCase() + " airport", code[1].toUpperCase() + " International Airport");
  if (/airport/i.test(place)) tries.push(place.replace(/^[^,]*,\s*/, ""));
  for (const t of tries) { const g = t && await geocode(t); if (g) return g; }
  return null;
}
// OSRM's free car profile runs about 25% slow on these Utah routes: SLC airport to
// Park City comes back as 53 min, while Uber's trip average is 42 min and Visit Park
// City says 35. Scale it to normal-traffic times; the page says to add time for snow.
const OSRM_TO_TRAFFIC = 0.8;

async function driveMinutes(a, b) {
  try {
    const r = await fetch("https://router.project-osrm.org/route/v1/driving/" + a.lon + "," + a.lat + ";" + b.lon + "," + b.lat + "?overview=false", { headers: OSM_HEADERS });
    if (!r.ok) return null;
    const d = await r.json();
    const sec = d && d.routes && d.routes[0] && d.routes[0].duration;
    return Number.isFinite(sec) ? Math.max(1, Math.round(sec * OSRM_TO_TRAFFIC / 60)) : null;
  } catch { return null; }
}

async function readLodging(env, body) {
  if (!body || typeof body.data !== "string" || !body.data) throw httpError(400, "Missing photo");
  if (body.data.length > MAX_IMAGE_B64) throw httpError(413, "Photo is too large");
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            readable: { type: "boolean", description: "false if this is not a booking, listing or map showing where we stay" },
            address: { type: "string", description: "Full street address of the place, with city and state, or empty if not shown" }
          },
          required: ["readable", "address"],
          additionalProperties: false
        }
      }
    },
    system: "You read screenshots of lodging bookings (Airbnb, hotel, VRBO) for friends planning a trip. Return only the property's street address. Never output guest names, confirmation codes, door codes or Wi-Fi passwords.",
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: safeMediaType(body.mediaType), data: body.data } },
      { type: "text", text: "What is the address of this place?" }
    ] }]
  });
  if (response.stop_reason === "refusal") return { readable: false, address: "" };
  const r = JSON.parse(response.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
  return { readable: !!r.readable, address: String(r.address || "").slice(0, 300) };
}

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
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
