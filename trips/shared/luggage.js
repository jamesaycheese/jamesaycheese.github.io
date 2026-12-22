// Will everyone and their ski bags fit in a car? And when to leave to return it on time.
// Same numbers as the Crew Tab app (ios/TripCore/LuggageFit.swift), so both give the same answer.
//
// Ski and snowboard bags are ~1.8 m long, so they only fit lying lengthwise: through a folded
// back seat or in a long cargo floor. Each car type has a few seat layouts, from every seat up
// to more seats folded, and each layout holds so many people, long bags and suitcases.
// A spare long-bag spot can take a suitcase; a suitcase spot can't take a long bag.
// Rule of thumb: a 5-seat SUV takes 3 people with 3 ski bags at most.
// Backpacks and small bags ride at people's feet and aren't counted.
(function (root) {
  const DEFAULT_SKI = 1, DEFAULT_SUITCASES = 0;

  // [seats, ski bags, suitcases], from no seats folded to most folded.
  const TABLE = {
    compact:     [[5, 0, 2], [4, 1, 2], [3, 2, 1], [2, 2, 3]],
    sedan:       [[5, 0, 3], [4, 1, 3], [3, 2, 2], [2, 2, 4]],
    coupe:       [[4, 0, 1], [3, 1, 1], [2, 2, 1]],
    convertible: [[4, 0, 1], [2, 1, 1]],
    wagon:       [[5, 0, 3], [4, 2, 3], [3, 3, 2], [2, 4, 4]],
    suv:         [[5, 0, 4], [4, 2, 3], [3, 3, 2], [2, 4, 4]],
    ev:          [[5, 0, 4], [4, 2, 3], [3, 3, 2], [2, 4, 4]],
    large_suv:   [[8, 0, 3], [7, 2, 3], [6, 3, 4], [5, 5, 4], [4, 6, 5]],
    minivan:     [[8, 0, 4], [7, 2, 4], [6, 4, 4], [5, 5, 5], [4, 6, 6]],
    pickup:      [[5, 4, 4]],
    van:         [[12, 4, 6], [10, 8, 8], [8, 10, 12]]
  };
  const TITLES = { sedan: "Sedan", compact: "Compact", suv: "SUV", large_suv: "Large SUV", minivan: "Minivan", pickup: "Pickup", van: "Van", coupe: "Coupe", convertible: "Convertible", wagon: "Wagon", ev: "Electric" };

  const MODELS = [
    ["ev", ["model 3", "model y", "model s", "model x", "tesla", "ioniq", "mach-e", "mach e", "bolt", "leaf", "polestar", "id.4", "id4", "ev6", "ev9", "rivian r1s", "lyriq", "electric", " ev"]],
    ["large_suv", ["tahoe", "suburban", "yukon", "expedition", "escalade", "navigator", "sequoia", "armada", "wagoneer", "land cruiser", "qx80", "large suv", "full size suv", "full-size suv", "premium suv"]],
    ["minivan", ["sienna", "odyssey", "pacifica", "carnival", "sedona", "town & country", "grand caravan", "voyager", "minivan", "mini van"]],
    ["pickup", ["f-150", "f150", "f-250", "silverado", "sierra", "ram 1500", "ram 2500", "tacoma", "tundra", "colorado", "ranger", "frontier", "titan", "gladiator", "ridgeline", "maverick", "pickup", "truck"]],
    ["van", ["transit", "sprinter", "promaster", "express van", "nv3500", "passenger van", "12 passenger", "15 passenger", "cargo van"]],
    ["convertible", ["convertible", "miata", "cabrio", "spyder", "roadster"]],
    ["coupe", ["mustang", "camaro", "challenger", "corvette", "brz", "gr86", "coupe"]],
    ["wagon", ["outback", "wagon", "v60", "v90", "alltrack"]],
    ["suv", ["rav4", "cr-v", "crv", "rogue", "escape", "equinox", "explorer", "highlander", "pilot", "4runner", "grand cherokee", "cherokee", "wrangler", "compass", "forester", "ascent", "crosstrek", "edge", "bronco", "tucson", "santa fe", "palisade", "sorento", "sportage", "telluride", "cx-5", "cx-50", "cx-9", "cx-90", "traverse", "blazer", "trax", "terrain", "acadia", "murano", "pathfinder", "kicks", "x3", "x5", "q5", "q7", "glc", "gle", "xc60", "xc90", "rx ", "nx ", "durango", "atlas", "tiguan", "suv", "crossover", "4x4", "awd"]],
    ["compact", ["corolla", "civic", "sentra", "elantra", "forte", "mazda3", "mazda 3", "jetta", "versa", "rio", "accent", "yaris", "mirage", "spark", "compact", "economy", "mini"]],
    ["sedan", ["camry", "accord", "altima", "malibu", "sonata", "k5", "optima", "fusion", "maxima", "impala", "charger", "300", "avalon", "legacy", "mazda6", "a4", "a6", "3 series", "5 series", "c-class", "e-class", "es ", "is ", "sedan", "standard", "intermediate", "full size", "full-size", "midsize"]]
  ];

  // Whole-word match: "tip" matches "Tip: 5.00" but not "multiple".
  const isWordChar = (c) => c != null && /[\p{L}\p{N}]/u.test(c);
  function has(text, phrase) {
    const p = phrase.trim();
    if (!p) return false;
    let start = 0, i;
    while ((i = text.indexOf(p, start)) !== -1) {
      if (!isWordChar(i === 0 ? null : text[i - 1]) && !isWordChar(i + p.length >= text.length ? null : text[i + p.length])) return true;
      start = i + 1;
    }
    return false;
  }
  function guess(model) {
    const m = String(model || "").toLowerCase();
    for (const [body, words] of MODELS) if (words.some((w) => has(m, w))) return body;
    return "sedan";
  }

  // The layouts for a car. `seats` overrides the type's usual count: a 7-seat SUV is treated as a
  // large SUV, and fewer seats than usual removes seats from every layout.
  function layouts(body, seats) {
    let type = TABLE[body] ? body : "sedan";
    if (seats != null && seats >= 7 && ["suv", "ev", "wagon", "sedan", "compact"].includes(type)) type = "large_suv";
    const rows = TABLE[type];
    const full = rows[0][0];
    const cut = seats != null ? Math.max(0, full - seats) : 0;
    const out = [];
    for (const r of rows) {
      const s = r[0] - cut;
      if (s >= 1) out.push({ seats: s, skiBags: r[1], suitcases: r[2], foldedSeats: full - r[0] });
    }
    return out;
  }

  const fits = (l, people, skiBags, suitcases) =>
    l.seats >= people && l.skiBags >= skiBags && l.suitcases + (l.skiBags - skiBags) >= suitcases;

  // status: "fits" | "tight" | "over"
  function check(body, seats, people, skiBags, suitcases) {
    const ls = layouts(body, seats);
    const maxPairs = ls.reduce((m, l) => Math.max(m, Math.min(l.seats, l.skiBags)), 0);
    const base = { people, skiBags, suitcases, maxPeopleWithSkiBags: maxPairs };
    if (!(people > 0 || skiBags > 0 || suitcases > 0)) return Object.assign(base, { status: "fits", layout: ls[0] || null, carsNeeded: 1, biggerTypes: [] });
    const l = ls.find((x) => fits(x, people, skiBags, suitcases));
    if (l) {
      // Tight: no seat and no bag spot left over (folding seats on its own is normal).
      const spare = (l.seats - people) + (l.suitcases + l.skiBags - skiBags - suitcases);
      return Object.assign(base, { status: spare === 0 ? "tight" : "fits", layout: l, carsNeeded: 1, biggerTypes: [] });
    }
    let n = 2;
    while (n < 10) {
      const p = Math.ceil(people / n), s = Math.ceil(skiBags / n), c = Math.ceil(suitcases / n);
      if (ls.some((x) => fits(x, p, s, c))) break;
      n++;
    }
    const bigger = ["minivan", "large_suv", "van"].filter((t) => t !== body && layouts(t, null).some((x) => fits(x, people, skiBags, suitcases)));
    return Object.assign(base, { status: "over", layout: null, carsNeeded: n, biggerTypes: bigger });
  }

  // When to leave to return the car: return time minus drive minus 20 min, rounded down to 5 minutes.
  const RETURN_BUFFER = 20;
  function leaveBy(hhmm, driveMinutes) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59 || !(driveMinutes >= 0)) return null;
    let t = h * 60 + mi - driveMinutes - RETURN_BUFFER;
    t -= ((t % 5) + 5) % 5;
    const dayBefore = t < 0;
    if (dayBefore) t += 24 * 60;
    return { time: String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"), dayBefore };
  }

  const api = { DEFAULT_SKI, DEFAULT_SUITCASES, RETURN_BUFFER, TABLE, TITLES, guess, layouts, fits, check, leaveBy };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Luggage = api;
})(typeof window !== "undefined" ? window : this);
