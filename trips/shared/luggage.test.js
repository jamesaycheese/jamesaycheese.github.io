// Run: node trips/shared/luggage.test.js
// Same checks as the Crew Tab app's TripCoreTests (luggage fit and leave-by), so both give the same answers.
const L = require("./luggage.js");
const assert = require("assert");
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ne = (a, b, m) => { assert.notDeepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const st = (...a) => L.check(...a).status;

// SUV rule of thumb: a 5-seat SUV takes 3 people with 3 ski bags at most.
const three = L.check("suv", 5, 3, 3, 0);
ne(three.status, "over"); eq(three.layout.foldedSeats, 2); eq(three.maxPeopleWithSkiBags, 3);
eq(st("suv", 5, 3, 4, 0), "over");
eq(st("suv", 5, 3, 6, 0), "over", "3 people, 6 bags");
eq(st("suv", 5, 3, 3, 3), "over");
const four = L.check("suv", 5, 4, 4, 0);
eq(four.status, "over"); eq(four.carsNeeded, 2); ok(four.biggerTypes.includes("minivan")); ok(four.biggerTypes.includes("large_suv"));
const five = L.check("suv", 5, 5, 5, 0);
eq(five.status, "over"); eq(five.carsNeeded, 2);
eq(st("suv", 5, 5, 0, 2), "fits");
eq(st("minivan", 7, 3, 3, 0), "fits");
eq(st("suv", 5, 3, 3, 0), "fits");
eq(st("suv", 5, 3, 3, 2), "tight");
eq(st("suv", 5, 6, 0, 0), "over");

// Other types
ne(st("minivan", null, 5, 5, 0), "over");
ne(st("large_suv", null, 5, 5, 2), "over");
eq(L.check("minivan", null, 6, 6, 0).carsNeeded, 2);
eq(st("sedan", 5, 3, 3, 0), "over");
ne(st("sedan", 5, 2, 2, 2), "over");
eq(st("compact", 5, 2, 2, 4), "over");
ne(st("van", null, 10, 8, 8), "over");
ne(st("suv", 5, 2, 0, 8), "over");
eq(st("suv", 5, 2, 5, 0), "over");
eq(st("suv", 5, 0, 0, 0), "fits");

// Seat override
eq(L.layouts("suv", 7)[0].seats, 7);
eq(L.layouts("sedan", 4).map((l) => l.seats), [4, 3, 2, 1]);
eq(st("sedan", 4, 5, 0, 0), "over");
ne(st("suv", 7, 4, 5, 0), "over");
eq(st("suv", 7, 5, 5, 0), "over");

// Every type, every mix up to 12 people / 12 ski bags / 12 suitcases.
for (const body of Object.keys(L.TABLE)) {
  for (const seats of [null, 2, 4, 5, 7, 8]) {
    const ls = L.layouts(body, seats);
    ok(ls.length > 0, body + " " + seats);
    for (const l of ls) ok(l.seats >= 1 && l.skiBags >= 0 && l.suitcases >= 0);
    for (let i = 1; i < ls.length; i++) { ok(ls[i].seats < ls[i - 1].seats); ok(ls[i].skiBags + ls[i].suitcases >= ls[i - 1].skiBags + ls[i - 1].suitcases); }
    for (let p = 0; p <= 12; p++) for (let s = 0; s <= 12; s++) for (let c = 0; c <= 12; c++) {
      const r = L.check(body, seats, p, s, c), fits = r.status !== "over";
      if (fits && p > 0) ne(st(body, seats, p - 1, s, c), "over");
      if (fits && s > 0) ne(st(body, seats, p, s - 1, c), "over");
      if (fits && c > 0) ne(st(body, seats, p, s, c - 1), "over");
      if (fits) { eq(r.carsNeeded, 1); ok(r.layout && L.fits(r.layout, p, s, c)); }
      else {
        ok(r.layout === null); ok(r.carsNeeded >= 2);
        if (r.carsNeeded < 10) { const k = r.carsNeeded; ok(ls.some((l) => L.fits(l, Math.ceil(p / k), Math.ceil(s / k), Math.ceil(c / k)))); }
        for (const t of r.biggerTypes) ok(L.layouts(t, null).some((l) => L.fits(l, p, s, c)));
      }
    }
  }
}

// Car type from the model name
eq(L.guess("Toyota RAV4"), "suv"); eq(L.guess("Ford Explorer or similar"), "suv"); eq(L.guess("Chevy Tahoe"), "large_suv");
eq(L.guess("Honda Odyssey"), "minivan"); eq(L.guess("Corolla"), "compact"); eq(L.guess(""), "sedan"); eq(L.guess("Tesla Model Y"), "ev");
eq(L.guess("multiple"), "sedan", "whole words only");
// 4 people with 1 ski bag each in a RAV4: doesn't fit (the app's trip default test)
eq(st(L.guess("Toyota RAV4"), 5, 4, 4, 0), "over"); eq(st(L.guess("Toyota RAV4"), 5, 4, 0, 0), "fits");

// Leave by: return time minus drive minus 20 min, rounded down to 5 minutes
eq(L.leaveBy("14:00", 45).time, "12:55");
eq(L.leaveBy("14:03", 0).time, "13:40");
eq(L.leaveBy("00:30", 20), { time: "23:50", dayBefore: true });
eq(L.leaveBy("25:00", 10), null);
eq(L.leaveBy("14:00", -1), null);

console.log("luggage tests passed: " + n + " checks");
