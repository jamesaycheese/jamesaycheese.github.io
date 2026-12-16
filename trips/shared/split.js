// Pure money math, in whole cents. Works in the browser (window.Split) and in Node (require).
(function (root) {
  // Split `cents` evenly across `ids`; leftover cents go to the first people in the list,
  // so the parts always add up to the total.
  function splitEvenly(cents, ids) {
    const n = ids.length;
    const out = {};
    if (!n) return out;
    const base = Math.floor(cents / n);
    let extra = cents - base * n;
    for (const id of ids) {
      out[id] = base + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
    }
    return out;
  }

  // entries: [{type:"bill", amountCents, paidBy, participants[]} | {type:"payment", amountCents, from, to}]
  // Returns per person { paid, share, sent, received, net } in cents.
  // net > 0 means the group owes this person money.
  function balances(peopleIds, entries) {
    const b = {};
    for (const id of peopleIds) b[id] = { paid: 0, share: 0, sent: 0, received: 0, net: 0 };
    const ensure = (id) => b[id] || (b[id] = { paid: 0, share: 0, sent: 0, received: 0, net: 0 });

    for (const e of entries) {
      if (e.type === "payment") {
        ensure(e.from).sent += e.amountCents;
        ensure(e.to).received += e.amountCents;
      } else {
        const parts = splitEvenly(e.amountCents, e.participants || []);
        ensure(e.paidBy).paid += e.amountCents;
        for (const id in parts) ensure(id).share += parts[id];
      }
    }
    for (const id in b) {
      const x = b[id];
      x.net = x.paid - x.share + x.sent - x.received;
    }
    return b;
  }

  // Fewest-ish transfers: repeatedly match the biggest debtor with the biggest creditor.
  function settle(bal) {
    const debtors = [], creditors = [];
    for (const id in bal) {
      const net = bal[id].net;
      if (net < 0) debtors.push({ id, amt: -net });
      else if (net > 0) creditors.push({ id, amt: net });
    }
    const byAmt = (a, b) => b.amt - a.amt || (a.id < b.id ? -1 : 1);
    const out = [];
    while (debtors.length && creditors.length) {
      debtors.sort(byAmt);
      creditors.sort(byAmt);
      const d = debtors[0], c = creditors[0];
      const amt = Math.min(d.amt, c.amt);
      out.push({ from: d.id, to: c.id, amountCents: amt });
      d.amt -= amt; c.amt -= amt;
      if (!d.amt) debtors.shift();
      if (!c.amt) creditors.shift();
    }
    return out;
  }

  function toCents(value) {
    const n = Number(String(value).replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(n) ? Math.round(n * 100) : NaN;
  }

  const api = { splitEvenly, balances, settle, toCents };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Split = api;
})(typeof window !== "undefined" ? window : globalThis);
