// Runs once the trip details are loaded (see boot.js).
window.startTrip = function () {
  "use strict";

  const T = window.TRIP;
  const S = window.Split;
  const $ = (id) => document.getElementById(id);
  const people = T.people.slice();
  const allIds = people.map((p) => p.id);
  const ids = people.filter((p) => !p.guest).map((p) => p.id); // the people on the whole trip
  const isGuest = (id) => !ids.includes(id);
  const nameOf = (id) => (people.find((p) => p.id === id) || { name: id }).name;
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: T.currency || "USD" });
  const fmt = (cents) => money.format((cents || 0) / 100);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const av = (id, cls) => '<img class="avatar' + (cls ? " " + cls : "") + '" src="' + esc((T.avatars && T.avatars[id]) || "avatars/" + encodeURIComponent(id) + ".jpg") + '" alt="" loading="lazy" onerror="this.remove()">';
  const who = (id) => av(id) + "<b>" + esc(nameOf(id)) + "</b>";
  const CAR_CATEGORIES = ["Car rental", "Gas", "Parking"];
  // Friendlier names for some stored categories.
  const CAT_LABELS = { Airbnb: "Lodging (Airbnb)", "Car rental": "Rental car", Other: "Others" };
  const catLabel = (c) => CAT_LABELS[c] || c || "Others";
  const DEMO = !T.apiBase;
  const KEY = "trip." + (T.slug || "default");

  let entries = [];
  let uploadedFlights = [];
  let me = localStorage.getItem(KEY + ".me") || "";
  let code = localStorage.getItem(KEY + ".code") || "";
  let billContext = null; // set when adding a bill from a car card: { people, category, title }
  let pendingImage = null; // { data, mediaType, url } for the bill being confirmed

  // ---------- Data layer ----------
  const Store = DEMO ? demoStore() : apiStore();

  function apiStore() {
    const base = T.apiBase.replace(/\/$/, "") + "/api/trips/" + encodeURIComponent(T.slug);
    async function call(path, opts) {
      opts = opts || {};
      const res = await fetch(base + path, {
        method: opts.method || "GET",
        headers: Object.assign({ "X-Trip-Code": code }, opts.body ? { "Content-Type": "application/json" } : {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || "Request failed (" + res.status + ")");
        err.status = res.status;
        throw err;
      }
      return data;
    }
    return {
      canReadReceipts: true,
      list: () => call("/entries").then((d) => d.entries),
      add: (entry, image) => call("/entries", { method: "POST", body: { entry, image } }).then((d) => d.entry),
      remove: (id) => call("/entries/" + encodeURIComponent(id), { method: "DELETE" }),
      readReceipt: (image) => call("/read-receipt", { method: "POST", body: image }),
      canReadFlights: true,
      listFlights: () => call("/flights").then((d) => d.flights),
      addFlight: (f) => call("/flights", { method: "POST", body: f }).then((d) => d.flight),
      removeFlight: (id) => call("/flights/" + encodeURIComponent(id), { method: "DELETE" }),
      readFlight: (image) => call("/read-flight", { method: "POST", body: image }),
      listCarMoves: () => call("/car-moves").then((d) => d.moves),
      moveCar: (person, to) => call("/car-moves", { method: "POST", body: { person, to } }).then((d) => d.moves),
      listDrivers: () => call("/car-drivers").then((d) => d.drivers),
      setDriver: (car, driver) => call("/car-drivers", { method: "POST", body: { car, driver } }).then((d) => d.drivers),
      getExtras: () => call("/extras"),
      setBags: (person, ski, suitcases) => call("/bags", { method: "POST", body: { person, ski, suitcases } }).then((d) => d.bags),
      setCarType: (car, body) => call("/car-type", { method: "POST", body: { car, body } }).then((d) => d.carTypes),
      setLodging: (address) => call("/lodging", { method: "POST", body: { address } }).then((d) => d.lodging),
      setDrive: (car, patch) => call("/drive", { method: "POST", body: Object.assign({ car }, patch) }).then((d) => d.lodging),
      readLodging: (image) => call("/read-lodging", { method: "POST", body: image }),
      receiptUrl: (id) => base + "/receipts/" + encodeURIComponent(id) + "?code=" + encodeURIComponent(code)
    };
  }

  function demoStore() {
    const DKEY = KEY + ".demo.entries";
    const demoExtras = (fn) => {
      const x = JSON.parse(localStorage.getItem(DKEY + ".extras") || '{"bags":{},"carTypes":{},"lodging":null}');
      fn(x); localStorage.setItem(DKEY + ".extras", JSON.stringify(x)); return x;
    };
    const load = () => JSON.parse(localStorage.getItem(DKEY) || "[]");
    const save = (list) => localStorage.setItem(DKEY, JSON.stringify(list));
    return {
      canReadReceipts: false,
      list: async () => load(),
      add: async (entry) => {
        const list = load();
        entry.id = "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        entry.createdAt = new Date().toISOString();
        list.push(entry);
        save(list);
        return entry;
      },
      remove: async (id) => save(load().filter((e) => e.id !== id)),
      readReceipt: async () => { throw new Error("The AI receipt reader is off in demo mode."); },
      canReadFlights: false,
      listFlights: async () => JSON.parse(localStorage.getItem(DKEY + ".flights") || "[]"),
      addFlight: async (f) => {
        const list = JSON.parse(localStorage.getItem(DKEY + ".flights") || "[]");
        f.id = "f" + Date.now().toString(36);
        f.createdAt = new Date().toISOString();
        list.push(f);
        localStorage.setItem(DKEY + ".flights", JSON.stringify(list));
        return f;
      },
      removeFlight: async (id) => localStorage.setItem(DKEY + ".flights", JSON.stringify(JSON.parse(localStorage.getItem(DKEY + ".flights") || "[]").filter((f) => f.id !== id))),
      readFlight: async () => { throw new Error("Reading flight screenshots is off in demo mode."); },
      listCarMoves: async () => JSON.parse(localStorage.getItem(DKEY + ".carmoves") || "{}"),
      moveCar: async (person, to) => {
        const m = JSON.parse(localStorage.getItem(DKEY + ".carmoves") || "{}");
        m[person] = to; localStorage.setItem(DKEY + ".carmoves", JSON.stringify(m)); return m;
      },
      listDrivers: async () => JSON.parse(localStorage.getItem(DKEY + ".drivers") || "{}"),
      setDriver: async (car, driver) => {
        const d = JSON.parse(localStorage.getItem(DKEY + ".drivers") || "{}");
        d[car] = driver; localStorage.setItem(DKEY + ".drivers", JSON.stringify(d)); return d;
      },
      getExtras: async () => JSON.parse(localStorage.getItem(DKEY + ".extras") || '{"bags":{},"carTypes":{},"lodging":null}'),
      setBags: async (person, ski, suitcases) => demoExtras((x) => { x.bags[person] = { ski, suitcases }; }).bags,
      setCarType: async (car, body) => demoExtras((x) => { if (body) x.carTypes[car] = body; else delete x.carTypes[car]; }).carTypes,
      // Demo mode has no map service: the drive time stays empty until someone types it.
      setLodging: async (address) => demoExtras((x) => { const keep = {}; for (const [k, v] of Object.entries((x.lodging || {}).drive || {})) if (v.manual) keep[k] = v; x.lodging = { address, drive: keep, returns: (x.lodging || {}).returns || {} }; }).lodging,
      setDrive: async (car, patch) => demoExtras((x) => {
        const l = x.lodging = x.lodging || { address: "", drive: {} };
        l.drive = l.drive || {}; l.returns = l.returns || {};
        if ("minutes" in patch) { if (patch.minutes === null || patch.minutes === "") delete l.drive[car]; else l.drive[car] = { minutes: Number(patch.minutes), manual: true }; }
        if ("returnAt" in patch) { if (!patch.returnAt) delete l.returns[car]; else l.returns[car] = patch.returnAt; }
      }).lodging,
      readLodging: async () => { throw new Error("Reading photos is off in demo mode."); },
      receiptUrl: () => ""
    };
  }

  // ---------- Startup ----------
  function init() {
    $("trip-name").textContent = T.name;
    $("who-wrap").hidden = false;
    $("trip-dates").textContent = T.dates || "";
    renderGlance();
    $("currency").textContent = T.currency || "USD";
    const meSel = $("me");
    for (const p of people) meSel.add(new Option(p.name, p.id));
    meSel.value = allIds.includes(me) ? me : "";
    const setMe = (id) => {
      me = id;
      meSel.value = id;
      localStorage.setItem(KEY + ".me", me);
      renderFaces();
      if (!$("content").hidden) renderAll();
    };
    meSel.addEventListener("change", () => setMe(meSel.value));
    $("faces").addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-me]");
      if (btn) setMe(btn.getAttribute("data-me"));
    });
    renderFaces();
    $("who-compact").addEventListener("click", (ev) => {
      if (ev.target.closest("#who-change")) $("who-wrap").classList.add("picking");
    });
    $("faces").addEventListener("click", () => $("who-wrap").classList.remove("picking"));
    // Phones: flight detail cards start folded; bottom bar shows where you are.
    // Highlight the tab for the section you're looking at (the last one whose top has passed a third of the screen).
    // Phones: the same topics also sit at the top and stay there while you scroll.
    const bottomTabs = document.querySelector(".tabs");
    if (bottomTabs && !document.querySelector(".tabs-top")) {
      const top = bottomTabs.cloneNode(true);
      top.classList.add("tabs-top");
      top.setAttribute("aria-label", "Trip sections (top)");
      bottomTabs.parentNode.insertBefore(top, bottomTabs);
    }
    const tabLinks = Array.from(document.querySelectorAll(".tabs a"));
    let tabTick = 0;
    const markTab = () => {
      tabTick = 0;
      let cur = null;
      for (const a of tabLinks) {
        const sec = document.querySelector(a.getAttribute("href"));
        if (sec && !sec.hidden && sec.getBoundingClientRect().top <= innerHeight / 3) cur = a;
      }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = tabLinks[tabLinks.length - 1];
      lightTab(cur);
    };
    function lightTab(cur) {
      const h = cur && cur.getAttribute("href");
      tabLinks.forEach((a) => a.classList.toggle("on", !!h && a.getAttribute("href") === h));
      const t = h && document.querySelector('.tabs-top a.on');
      if (t && t.parentNode.scrollWidth > t.parentNode.clientWidth) t.parentNode.scrollTo({ left: t.offsetLeft - 12, behavior: "smooth" });
    }
    let tabHold = 0; // after a tap, keep that tab lit while the page scrolls there
    addEventListener("scroll", () => { if (!tabTick && Date.now() > tabHold) tabTick = requestAnimationFrame(markTab); }, { passive: true });
    for (const a of tabLinks) a.addEventListener("click", () => { tabHold = Date.now() + 1200; lightTab(a); });

    if (DEMO) {
      const note = $("mode-note");
      note.hidden = false;
      note.textContent = "Demo mode: bills are saved only in this browser, and receipt reading is off until the backend is connected.";
    }

    wireDialogs();
    wireFlights();
    $("gate-form").addEventListener("submit", (ev) => {
      ev.preventDefault();
      code = $("gate-code").value.trim();
      localStorage.setItem(KEY + ".code", code);
      load();
    });

    if (!DEMO && !code) showGate();
    else load();
  }

  function renderFaces() {
    const mePerson = people.find((p) => p.id === me);
    $("who-wrap").classList.toggle("has-me", !!mePerson);
    $("who-compact").innerHTML = mePerson
      ? '<span class="label">I am</span>' + av(me) + "<b>" + esc(mePerson.name) + '</b><button type="button" class="btn btn-small" id="who-change">Change</button>' : "";
    $("faces").innerHTML = people.map((p) =>
      '<button type="button" class="face' + (p.id === me ? " is-me" : "") + '" data-me="' + esc(p.id) + '" aria-pressed="' + (p.id === me) + '">' +
      av(p.id) + "<span>" + esc(p.name) + "</span>" + (p.guest ? '<small>dinner only</small>' : "") + "</button>").join("");
  }

  function showGate(message) {
    $("gate").hidden = false;
    $("content").hidden = true;
    const err = $("gate-error");
    err.hidden = !message;
    err.textContent = message || "";
  }

  async function load() {
    try {
      let moves;
      let ex;
      [entries, uploadedFlights, moves, drivers, ex] = await Promise.all([Store.list(), Store.listFlights().catch(() => []), Store.listCarMoves().catch(() => ({})), Store.listDrivers().catch(() => ({})), Store.getExtras().catch(() => ({}))]);
      setExtras(ex);
      applyCarMoves(moves);
      $("gate").hidden = true;
      $("content").hidden = false;
      renderAll();
    } catch (e) {
      if (e.status === 401) {
        localStorage.removeItem(KEY + ".code");
        showGate("That code didn't work. Check the group chat and try again.");
      } else {
        showGate("Couldn't load the trip: " + e.message);
      }
    }
  }

  // ---------- Rendering ----------
  function renderAll() {
    const bal = S.balances(allIds, entries);
    const transfers = S.settle(bal);
    renderMeCard(bal, transfers);
    renderStats(bal);
    renderBills();
    renderTransfers(transfers);
    renderBalances(bal);
    renderFlights();
    renderRooms();
    renderCars();
  }

  function chips(list) {
    if (!list || !list.length) return '<span class="chip chip-empty">To be decided</span>';
    return list.map((id) => '<span class="chip' + (id === me ? " chip-me" : "") + '">' + av(id) + esc(nameOf(id)) + "</span>").join("");
  }

  // Start/end dates from "… Thu Jan 21 – Mon Jan 25, 2027"
  const isoOf = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  function tripRange() {
    const m = /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\s*[–-]\s*(?:\w{3} )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)? ?(\d{1,2}), (\d{4})/.exec(T.dates || "");
    if (!m) return null;
    const mo = (x) => "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(x) / 3;
    const end = new Date(+m[5], mo(m[3] || m[1]), +m[4]);
    let start = new Date(+m[5], mo(m[1]), +m[2]);
    if (start > end) start.setFullYear(start.getFullYear() - 1);
    return { start, end };
  }
  function renderGlance() {
    const el = $("trip-glance");
    if (!el) return;
    const r = tripRange(), bits = [];
    if (r) {
      const now = window.TRIP_NOW ? new Date(window.TRIP_NOW) : new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const day = 864e5, nights = Math.round((r.end - r.start) / day);
      const toGo = Math.round((r.start - today) / day);
      const pill = toGo > 1 ? toGo + " days to go" : toGo === 1 ? "Tomorrow!" : today <= r.end ? "Day " + (Math.round((today - r.start) / day) + 1) + " of " + (nights + 1) : "Trip done";
      el.innerHTML = '<span class="glance-pill">' + pill + "</span>";
      bits.push(nights + " nights");
    } else el.innerHTML = "";
    if (ids.length) bits.push(ids.length + " people");
    if (T.cars && T.cars.length) bits.push(T.cars.length + " cars");
    if (T.airbnb && T.airbnb.rooms) bits.push(T.airbnb.rooms.length + " bedrooms");
    el.innerHTML += bits.map((b) => '<span class="glance-bit">' + b + "</span>").join("");
  }

  function renderMeCard(bal, transfers) {
    const sec = $("me-card-section");
    if (!me) { sec.hidden = true; return; }
    sec.hidden = false;
    const room = T.airbnb.rooms.find((r) => r.people.includes(me));
    const car = T.cars.find((c) => c.people.includes(me));
    const flight = flightGroups().groups.find((g) => g.people.includes(me));
    const b = bal[me] || { share: 0, net: 0, paid: 0 };
    const owe = transfers.filter((t) => t.from === me);
    const owed = transfers.filter((t) => t.to === me);
    let money = "";
    if (owe.length) money = owe.map((t) => "Pay <b>" + esc(nameOf(t.to)) + "</b> " + fmt(t.amountCents)).join("<br>");
    else if (owed.length) money = owed.map((t) => "<b>" + esc(nameOf(t.from)) + "</b> pays you " + fmt(t.amountCents)).join("<br>");
    else money = "You're all square.";

    // What this person still needs to send in.
    const todo = [];
    if (!flight && !isGuest(me)) todo.push('Your flight isn\'t on the page yet. <button class="btn btn-small btn-solid" type="button" data-todo="flight">Upload flight screenshot</button>');
    if (car) {
      const ci = T.cars.indexOf(car);
      if (!carBills(car).some((e) => e.category === "Car rental"))
        todo.push("No rental receipt for " + esc(car.name) + " yet. If you booked it, upload it. " + '<button class="btn btn-small btn-solid" type="button" data-todo="car" data-car="' + ci + '">Upload rental receipt</button>');
      if (!car.pickup) todo.push("Rental details for " + esc(car.name) + " (pick-up place and time) aren't in yet. If you booked it, send the booking to James.");
    }
    const todoHtml = todo.length ? '<div class="me-todo" role="alert"><b>Still missing from you</b><ul>' + todo.map((t) => "<li>" + t + "</li>").join("") + "</ul></div>" : "";

    const rowsOf = (list) => list.map(([icon, label, value, sub]) =>
      '<div class="me-row"><span class="me-ico">' + icon + '</span><span class="me-txt"><span class="label">' + label + "</span><b>" + value + "</b>" + (sub ? '<span class="me-sub">' + sub + "</span>" : "") + "</span></div>").join("");
    const legTxt = (l) => l ? (l.flight ? "Flight " + esc(l.flight) + " · " : "") + esc(fmtDate(l.date)) : "";
    const legSub = (l) => l && (l.depart || l.arrive) ? esc(apCode(l.from)) + " " + esc(l.depart || "--") + " → " + esc(apCode(l.to)) + " " + esc(l.arrive || "--") : "";
    const mates = (list) => list.filter((id) => id !== me).map(nameOf).map(esc).join(", ");
    const rows = [
      [ME_ICONS.bed, "Your bed", room ? esc(room.name) + " · " + esc(room.beds) : isGuest(me) ? "Not staying at the Airbnb" : "To be decided", room && room.people.length > 1 ? "With " + mates(room.people) : ""],
      [ME_ICONS.out, "Flying in", flight && flight.out ? legTxt(flight.out) : isGuest(me) ? "—" : "Not sent yet", flight ? legSub(flight.out) : ""],
      [ME_ICONS.back, "Flying home", flight && flight.back ? legTxt(flight.back) : isGuest(me) ? "—" : "Not sent yet", flight ? legSub(flight.back) : ""],
      [ME_ICONS.car, "Your car", car ? esc(car.name) + (car.driver ? " · " + (car.driver === me ? "you drive" : esc(nameOf(car.driver)) + " drives") : "") : isGuest(me) ? "Not in our cars" : "To be decided", car ? "With " + mates(car.people) : ""]
    ];
    const net = b.net || 0;
    const money3 = '<div class="me-money3"><div><span class="label">Your share</span><b>' + fmt(b.share) + '</b></div><div><span class="label">You paid</span><b>' + fmt(b.paid) + '</b></div><div><span class="label">' + (net > 0 ? "You get back" : net < 0 ? "You owe" : "Balance") + '</span><b class="' + (net > 0 ? "pos" : net < 0 ? "neg" : "") + '">' + fmt(Math.abs(net)) + "</b></div></div>";

    // Ready-for-the-trip checklist
    const checks = [
      ["Bed", !!room || isGuest(me)],
      ["Flight", !!flight || isGuest(me)],
      ["Car", !!car || isGuest(me)],
      ["Paid up", !owe.length]
    ];
    const doneN = checks.filter((c) => c[1]).length;
    const ready = '<div class="me-ready"><div class="me-ready-top"><span class="label">Ready for the trip</span><span class="me-ready-n">' + doneN + " / " + checks.length + '</span></div><div class="me-bar"><i style="width:' + Math.round(doneN / checks.length * 100) + '%"></i></div>' +
      '<div class="me-checks">' + checks.map(([t, ok]) => '<span class="me-check' + (ok ? " ok" : "") + '">' + (ok ? "✓" : "○") + " " + t + "</span>").join("") + "</div></div>";

    // Packing list, saved on this phone
    const packed = JSON.parse(localStorage.getItem(KEY + ".pack." + me) || "[]");
    const packN = PACK.filter((x) => packed.includes(x)).length;
    const pack = '<details class="me-pack"' + (openRows.has("pack") ? " open" : "") + ' data-row="pack"><summary><span class="label">Packing list</span><span class="me-ready-n">' + packN + " / " + PACK.length + "</span></summary>" +
      '<div class="me-pack-list">' + PACK.map((x) => '<label><input type="checkbox" data-pack="' + esc(x) + '"' + (packed.includes(x) ? " checked" : "") + "> " + esc(x) + "</label>").join("") + "</div></details>";

    $("me-card").innerHTML =
      "<h2>" + av(me, "avatar-lg") + "Hi " + esc(nameOf(me)) + "</h2>" + todoHtml + ready +
      '<div class="me-rows">' + rowsOf(rows) + "</div>" + money3 +
      '<p class="me-money">' + money + "</p>" +
      '<div class="me-actions"><span class="label">Paid for something?</span>' +
      '<button class="btn btn-small btn-solid" type="button" data-todo="item-photo">Upload item (receipt photo)</button>' +
      '<button class="btn btn-small btn-light" type="button" data-todo="item-hand">Add item by hand</button></div>' + pack;
  }
  const ME_ICONS = {
    bed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h2v6h6V8h7a3 3 0 0 1 3 3v8h-2v-3H5v3H3zm5 1.5A2 2 0 1 1 8 11.5 2 2 0 0 1 8 7.5z"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 19h19v2h-19zm19.3-9.4c-.2-.8-1-1.3-1.8-1.1L14.6 10 7.7 3.6l-1.9.5 4.1 7.2-5 1.3-2-1.5-1.5.4 2.6 4.5 16.6-4.4c.9-.3 1.4-1.1 1.2-2z"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 19h19v2h-19zm7.9-6.1 4.4 1.2 5.5 1.5c.8.2 1.6-.3 1.8-1.1s-.3-1.6-1.1-1.8l-5.3-1.4-2.8-9-1.9-.5v8.3l-5-1.3-.9-2.3-1.5-.4v5.2z"/></svg>',
    car: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11a2 2 0 0 1 2 2v5h-2v2h-3v-2H8v2H5v-2H3v-5a2 2 0 0 1 2-2zm2.1 0h9.8l-1-3H8.1zM6.5 16a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm11 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg>'
  };
  const PACK = ["ID and boarding pass", "Snowboard or rental booking", "Boots", "Helmet", "Goggles", "Gloves", "Base layers", "Snow jacket and pants", "Neck warmer", "Wool socks", "Sunscreen and lip balm", "Phone charger", "Swimsuit (hot tub)", "Cash or card for tips"];

  function renderStats(bal) {
    const bills = entries.filter((e) => e.type !== "payment");
    const total = bills.reduce((s, e) => s + e.amountCents, 0);
    // Average of what each person on the whole trip owes for their share (dinner guests left out).
    const avg = ids.length ? Math.round(ids.reduce((s, id) => s + bal[id].share, 0) / ids.length) : 0;
    $("stats").innerHTML =
      stat("Trip total", fmt(total)) +
      stat("Average per person", fmt(avg)) +
      (me && bal[me] ? stat("Your share", fmt(bal[me].share)) : stat("Bills", String(bills.length)));
  }
  const stat = (label, value) => '<div class="stat"><span class="label">' + esc(label) + "</span><b>" + esc(value) + "</b></div>";

  const CAT_EMOJI = { Airbnb: "🏠", "Car rental": "🚗", Gas: "⛽", Dinner: "🍽️", Lunch: "🥪", "Dinner & food": "🍽️", Groceries: "🛒", "Lift tickets": "🎿", "Gear rental": "🏂", Parking: "🅿️", Other: "🧾" };
  const mmddOf = (iso) => /^\d{4}-(\d{2})-(\d{2})$/.test(iso || "") ? iso.slice(5, 7) + "/" + iso.slice(8, 10) : "";
  const ICON_BILL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2zm3 5v2h6V7zm0 4v2h6v-2z"/></svg>';
  const ICON_SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3 1.4-1.4L22 8l-5.6 5.4L15 12l3-3H7zm10 10H6l3 3-1.4 1.4L2 16l5.6-5.4L9 12l-3 3h11z"/></svg>';
  const ICON_PEOPLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 19c0-3 3.1-5 7-5s7 2 7 5v1H2zm15.5-4.8c2.6.4 4.5 1.9 4.5 3.8v2h-4v-1c0-1.9-.2-3.4-.5-4.8z"/></svg>';
  const head = (kind, icon, title, count, extra) => '<section class="ls-card ls-' + kind + '"><header><span class="ls-icon">' + icon + "</span><h3>" + title + '</h3><span class="fl-count">' + count + "</span>" + (extra || "") + "</header>";

  function renderBills() {
    const list = entries.slice().sort((a, b) => (b.date || b.createdAt || "").localeCompare(a.date || a.createdAt || ""));
    if (!list.length) {
      $("bill-list").innerHTML = '<p class="empty">No bills yet. Upload a receipt photo to add the first one.</p>';
      return;
    }
    const all = seeAll.has("bills"), LIMIT = 5;
    const more = list.length > LIMIT ? '<button type="button" class="fl-all" data-seeall="bills">' + (all ? "Show less" : "See all") + " ›</button>" : "";
    $("bill-list").innerHTML = head("bill", ICON_BILL, "Bills", (() => { const nb = list.filter((e) => e.type !== "payment").length, np = list.length - nb; return nb + (nb === 1 ? " bill" : " bills") + (np ? " · " + np + (np === 1 ? " payment" : " payments") : ""); })(), more) + list.map((e, n) => {
      const del = '<button class="link-btn" data-del="' + esc(e.id) + '" type="button">Delete</button>';
      const rk = "bill|" + e.id, hide = n >= LIMIT && !all ? " fl-extra" : "";
      if (e.type === "payment") {
        const mine = e.from === me || e.to === me;
        return '<details class="ls-row' + (mine ? " ls-me" : "") + hide + '" data-row="' + rk + '"' + (openRows.has(rk) ? " open" : "") + ">" +
          '<summary><span class="ls-pic ls-tile ls-pay">💸</span><span class="ls-main"><b>' + esc(nameOf(e.from)) + " paid " + esc(nameOf(e.to)) + "</b>" +
          '<span class="ls-sub">Payment' + (e.date ? " · " + esc(mmddOf(e.date)) : "") + "</span></span>" +
          '<span class="ls-side"><span class="ls-amt">' + fmt(e.amountCents) + '</span><span class="ls-faces">' + stack([e.from, e.to]) + "</span></span></summary>" +
          '<div class="ls-detail"><p class="meta">' + del + "</p></div></details>";
      }
      const parts = e.participants || [], n2 = parts.length;
      const each = n2 ? fmt(Math.round(e.amountCents / n2)) : "";
      const everyone = n2 === ids.length && parts.every((id) => ids.includes(id));
      const receipt = e.hasReceipt && Store.receiptUrl(e.id) ? '<a href="' + esc(Store.receiptUrl(e.id)) + '" target="_blank" rel="noopener">Receipt</a> · ' : "";
      const mine = parts.includes(me) || e.paidBy === me;
      return '<details class="ls-row' + (mine ? " ls-me" : "") + hide + '" data-row="' + rk + '"' + (openRows.has(rk) ? " open" : "") + ">" +
        '<summary><span class="ls-pic ls-tile">' + (CAT_EMOJI[e.category] || "🧾") + '</span><span class="ls-main"><b>' + esc(e.title) + "</b>" +
        '<span class="ls-sub"><span class="ls-k">Paid by</span>' + av(e.paidBy) + "<span>" + esc(nameOf(e.paidBy)) + "</span>" + (e.date ? '<span class="ls-k"> · ' + esc(mmddOf(e.date)) + "</span>" : "") + "</span></span>" +
        '<span class="ls-side"><span class="ls-amt">' + fmt(e.amountCents) + '</span><span class="ls-faces">' + stack(parts) + "</span></span></summary>" +
        '<div class="ls-detail"><div class="chips">' + chips(parts) + "</div>" +
        '<p class="meta">' + esc(catLabel(e.category)) + " · Split " + (everyone ? "between everyone" : "between " + n2 + " people") + " · " + each + " each</p>" +
        '<p class="meta">' + receipt + del + "</p></div></details>";
    }).join("") + "</section>";
  }

  function renderTransfers(transfers) {
    const box = head("owe", ICON_SWAP, "To settle up", transfers.length + (transfers.length === 1 ? " payment" : " payments"));
    if (!transfers.length) {
      $("transfers").innerHTML = box + '<p class="empty ls-empty">Nobody owes anything right now.</p></section>';
      return;
    }
    const mineFirst = (t) => (t.from === me || t.to === me ? 0 : 1);
    transfers = transfers.slice().sort((a, b) => mineFirst(a) - mineFirst(b));
    $("transfers").innerHTML = box + transfers.map((t) =>
      '<div class="ls-row ls-static' + (t.from === me || t.to === me ? " ls-me" : "") + '">' +
      '<span class="ls-faces ls-pair">' + av(t.from) + '<span class="ls-arrow">→</span>' + av(t.to) + "</span>" +
      '<span class="ls-main"><b>' + esc(nameOf(t.from)) + " → " + esc(nameOf(t.to)) + '</b><span class="ls-sub">' + (t.from === me ? "You pay " + esc(nameOf(t.to)) : t.to === me ? esc(nameOf(t.from)) + " pays you" : esc(nameOf(t.from)) + " pays " + esc(nameOf(t.to))) + "</span></span>" +
      '<span class="ls-side"><span class="ls-amt">' + fmt(t.amountCents) + "</span>" +
      '<button class="btn btn-small" type="button" data-paid="' + esc(t.from) + "|" + esc(t.to) + "|" + t.amountCents + '">Mark paid</button></span></div>'
    ).join("") + "</section>";
  }

  function renderBalances(bal) {
    const rows = [];
    for (const p of people) {
      const b = bal[p.id];
      if (p.guest && !b.paid && !b.share && !b.sent && !b.received) continue;
      const net = b.net, rk = "bal|" + p.id;
      const amt = net > 0 ? "+" + fmt(net) : net < 0 ? "−" + fmt(-net) : fmt(0);
      const word = net > 0 ? "gets back" : net < 0 ? "owes" : "even";
      rows.push('<details class="ls-row' + (p.id === me ? " ls-me" : "") + '" data-row="' + rk + '"' + (openRows.has(rk) ? " open" : "") + ">" +
        '<summary><span class="ls-faces">' + av(p.id) + '</span><span class="ls-main"><b>' + esc(p.name) + '</b><span class="ls-sub"><span class="ls-k">Paid</span><span>' + fmt(b.paid) + '</span><span class="ls-k"> · Share</span><span>' + fmt(b.share) + "</span></span></span>" +
        '<span class="ls-side"><span class="ls-bal ' + (net < 0 ? "neg" : net > 0 ? "pos" : "") + '">' + amt + '</span><span class="ls-bal-k">' + word + "</span></span></summary>" +
        '<div class="ls-detail"><p class="meta">Paid for bills: ' + fmt(b.paid) + " · Share of bills: " + fmt(b.share) + "</p>" +
        '<p class="meta">Paid back: ' + fmt(b.sent) + " · Got back: " + fmt(b.received) + "</p></div></details>");
    }
    $("balances").innerHTML = head("people", ICON_PEOPLE, "Per person", rows.length + " people") + rows.join("") + "</section>";
  }

  // ---------- Flights ----------
  const fmtDate = (iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return iso || "";
    const d = new Date(iso + "T12:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };
  // "10:05 AM" -> minutes after midnight
  const toMin = (t) => {
    const m = /^(\d{1,2}):(\d{2})\s*([ap])\.?m?\.?$/i.exec(String(t || "").trim());
    if (!m) return null;
    return (Number(m[1]) % 12 + (m[3].toLowerCase() === "p" ? 12 : 0)) * 60 + Number(m[2]);
  };
  // "Chicago Midway (MDW)" -> "MDW"
  const apCode = (place) => { const m = /\(([A-Z]{3})\)/.exec(place || ""); return m ? m[1] : (place || ""); };
  // Winter UTC offsets in hours, to show trip length across time zones.
  const TZ = { MDW: -6, ORD: -6, SLC: -7, DEN: -7, PHX: -7, LAX: -8, SFO: -8, SEA: -8, LAS: -8, JFK: -5, LGA: -5, EWR: -5, BOS: -5, ATL: -5, DFW: -6, IAH: -6, MSP: -6 };
  const duration = (l) => {
    const a = toMin(l.depart), b = toMin(l.arrive), fa = TZ[apCode(l.from)], fb = TZ[apCode(l.to)];
    if (a == null || b == null || fa == null || fb == null) return "";
    let m = (b - fb * 60) - (a - fa * 60);
    if (m <= 0) m += 1440;
    return Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
  };
  const legKey = (l) => l ? (l.flight || "").replace(/\s+/g, "").toLowerCase() + "@" + (l.date || "") : "-";

  // Each person's flight: from config first, then the newest upload for them wins.
  // People with the same outbound and return flights are grouped together.
  function flightGroups() {
    const byPerson = {};
    const sources = (T.flights || []).map((f) => Object.assign({ source: "config" }, f))
      .concat(uploadedFlights.slice().sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "")));
    for (const f of sources) for (const id of f.people) byPerson[id] = f;
    const groups = {};
    for (const id of allIds) {
      const f = byPerson[id];
      if (!f) continue;
      const key = legKey(f.out) + "|" + legKey(f.back);
      if (!groups[key]) groups[key] = { out: f.out, back: f.back, people: [], uploads: [] };
      groups[key].people.push(id);
      if (f.id && !groups[key].uploads.includes(f)) groups[key].uploads.push(f);
    }
    const when = (l) => (l && l.date || "9999") + String(toMin(l && l.depart) ?? 9999).padStart(4, "0");
    const list = Object.values(groups).sort((a, b) => when(a.out || a.back).localeCompare(when(b.out || b.back)));
    const missing = ids.filter((id) => !byPerson[id]);
    return { groups: list, missing };
  }

  let pickedDay = null, timeMode = "depart";
  // Two faces, then a white circle with a grey + for everyone else (tap to see them all).
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>';
  const plusFaces = (ids, tag) => ids.length <= 2 ? ids.map((id) => '<span title="' + esc(nameOf(id)) + '">' + av(id) + "</span>").join("")
    : ids.slice(0, 2).map((id) => '<span title="' + esc(nameOf(id)) + '">' + av(id) + "</span>").join("") +
      "<" + tag + ' class="plus-more"' + (tag === "button" ? ' type="button" data-plus' : "") + ' title="' + esc(ids.slice(2).map(nameOf).join(", ")) + '" aria-label="' + (ids.length - 2) + ' more">' + PLUS + "</" + tag + ">" +
      '<span class="faces-rest">' + ids.slice(2).map((id) => '<span title="' + esc(nameOf(id)) + '">' + av(id) + "</span>").join("") + "</span>";
  function renderFlights() {
    const { groups, missing } = flightGroups();
    const leg = (label, l) => {
      if (!l) return "";
      const dur = duration(l);
      const stops = l.via ? "1 stop · " + esc(l.via) : "Non-stop";
      return '<div class="pass"><div class="pass-head"><span>' + label + "</span><span>" + esc(fmtDate(l.date)) + (l.flight ? " · Flight " + esc(l.flight) : "") + "</span></div>" +
        '<div class="pass-body"><div class="pass-end"><span class="pass-k">Depart</span><b class="pass-time">' + esc(l.depart || "--") + '</b><span class="pass-code">' + esc(apCode(l.from)) + "</span></div>" +
        '<div class="pass-mid">' + (dur ? "<span>" + dur + "</span>" : "") + '<div class="pass-line"><i></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" transform="rotate(90 12 12)"/></svg></div><span>' + stops + "</span></div>" +
        '<div class="pass-end pass-right"><span class="pass-k">Arrive</span><b class="pass-time">' + esc(l.arrive || "--") + '</b><span class="pass-code">' + esc(apCode(l.to)) + "</span></div></div></div>";
    };
    // Timeline: who lands when (for airport pickups), and who leaves when.
    // When is this local time, as a real moment? Uses the airport's time zone when known.
    const instant = (date, time, place) => {
      const m = toMin(time); if (!date || m == null) return null;
      const [y, mo, d] = date.split("-").map(Number); const tz = TZ[apCode(place)];
      return tz == null ? new Date(y, mo - 1, d, 0, m).getTime() : Date.UTC(y, mo - 1, d) + (m - tz * 60) * 60000;
    };
    const now = window.TRIP_NOW ? new Date(window.TRIP_NOW).getTime() : Date.now();
    const notYet = missing.length ? '<p class="meta tl-missing">No flight yet: ' + missing.map(nameOf).map(esc).join(", ") + "</p>" : "";
    // One line per travel day: every take-off and landing as a stop, with the faces of who is there.
    const dayLines = () => {
      const ev = {};
      for (const g of groups) for (const key of ["out", "back"]) {
        const l = g[key]; if (!l || !l.date) continue;
        for (const [kind, time, place] of [["off", l.depart, l.from], ["land", l.arrive, l.to]]) {
          const at = instant(l.date, time, place);
          const k = l.date + "|" + kind + "|" + (at ?? time) + "|" + apCode(place);
          if (!ev[k]) ev[k] = { date: l.date, kind, time, place: apCode(place), at: at ?? Infinity, people: [] };
          for (const id of g.people) if (!ev[k].people.includes(id)) ev[k].people.push(id);
        }
      }
      const byDay = {};
      for (const e of Object.values(ev)) (byDay[e.date] = byDay[e.date] || []).push(e);
      const days = Object.keys(byDay).sort();
      if (!days.length) return "";
      // Show one day at a time: the picked day, else today if it's a travel day, else the next one coming up.
      const d0 = new Date(now), today = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
      const day = days.includes(pickedDay) ? pickedDay : (days.find((d) => d >= today) || days[days.length - 1]);
      const tabs = days.length > 1 ? '<div class="dl-tabs" role="tablist">' + days.map((d) => '<button type="button" role="tab" class="dl-tab' + (d === day ? " on" : "") + '" aria-selected="' + (d === day) + '" data-day="' + d + '">' + esc(fmtDate(d)) + (d === today ? " · today" : "") + "</button>").join("") + "</div>" : "";
      return '<div class="daylines"><h3 class="sub">Who is where</h3>' + tabs + [day].map((d) => {
        const list = byDay[d].sort((a, b) => a.at - b.at || (a.kind === "off" ? -1 : 1));
        let html = "";
        list.forEach((e, i) => {
          if (i) {
            const gap = isFinite(e.at) && isFinite(list[i - 1].at) ? Math.max(0, (e.at - list[i - 1].at) / 60000) : 60;
            html += '<div class="dl-gap" style="flex-grow:' + (1 + Math.sqrt(gap) / 3).toFixed(2) + '"></div>';
          }
          const mine = e.people.includes(me);
          html += '<div class="dl-stop dl-' + e.kind + (mine ? " dl-me" : "") + '"><b class="dl-time">' + esc(e.time || "TBD") + "</b>" +
            '<span class="dl-dot"></span><span class="dl-what">' + (e.kind === "off" ? "Leaves " : "Lands ") + esc(e.place) + "</span>" +
            '<div class="dl-faces">' + plusFaces(e.people, "button") + "</div>" +
            (e.people.length > 2 ? '<div class="dl-names">' + e.people.map(nameOf).map(esc).join(", ") + "</div>" : "") + "</div>";
        });
        return '<div class="dayline"><div class="dl-day">' + esc(fmtDate(d)) + '</div><div class="dl-scroll"><div class="dl-track">' + html + "</div></div></div>";
      }).join("") + "</div>";
    };
    // Flight list (one row per flight, tap a row for the details), like a boarding-pass summary.
    const CITY = { MDW: "Chicago", ORD: "Chicago", SLC: "Salt Lake", DEN: "Denver", LAX: "Los Angeles", SFO: "San Francisco", SEA: "Seattle", LAS: "Las Vegas", PHX: "Phoenix", JFK: "New York", LGA: "New York", EWR: "Newark", BOS: "Boston", ATL: "Atlanta", DFW: "Dallas", IAH: "Houston", MSP: "Minneapolis" };
    const city = (place) => CITY[apCode(place)] || String(place || "").replace(/\s*\([A-Z]{3}\)\s*$/, "") || apCode(place);
    const mmdd = (iso) => /^\d{4}-(\d{2})-(\d{2})$/.test(iso || "") ? iso.slice(5, 7) + "/" + iso.slice(8, 10) : "";
    const clock = (t) => { const m = /^(\d{1,2}:\d{2})\s*([AP]M)$/i.exec(String(t || "").trim()); return m ? m[1] + '<small>' + m[2].toUpperCase() + "</small>" : esc(t || "--"); };
    const flightList = (key) => {
      const rows = {};
      groups.forEach((g, i) => {
        const l = g[key]; if (!l) return;
        const k = legKey(l);
        if (!rows[k]) rows[k] = { l, people: [], uploads: [], gi: [], at: (timeMode === "arrive" ? instant(l.date, l.arrive, l.to) : null) ?? instant(l.date, l.depart, l.from) ?? Infinity };
        for (const id of g.people) if (!rows[k].people.includes(id)) rows[k].people.push(id);
        for (const u of g.uploads) if (!rows[k].uploads.includes(u)) rows[k].uploads.push(u);
        rows[k].gi.push(i);
      });
      const list = Object.values(rows).sort((a, b) => a.at - b.at);
      if (!list.length) return "";
      const id = "fl-" + key, all = seeAll.has(id);
      const plane = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" transform="rotate(90 12 12)"/></svg>';
      const body = list.map((r, n) => {
        const l = r.l, rk = key + "|" + legKey(l);
        const faces = r.people.slice(0, 2).map((pid) => av(pid)).join("") + (r.people.length > 2 ? '<span class="plus-more" title="' + esc(r.people.slice(2).map(nameOf).join(", ")) + '" aria-label="' + (r.people.length - 2) + ' more">' + PLUS + "</span>" : "");
        const other = key === "out" ? "back" : "out";
        const pair = r.gi.map((i) => groups[i][other]).filter(Boolean);
        const pairNote = pair.length ? '<p class="meta">' + (key === "out" ? "Coming home: " : "Going: ") + Array.from(new Set(pair.map((x) => esc(fmtDate(x.date)) + " · Flight " + esc(x.flight)))).join("; ") + "</p>" : "";
        const del = r.uploads.map((u) => '<button class="link-btn" type="button" data-delflight="' + esc(u.id) + '">Remove uploaded flight (' + u.people.map(nameOf).map(esc).join(", ") + ")</button>").join("<br>");
        return '<details class="fl-row' + (r.people.includes(me) ? " fl-me" : "") + (n >= 3 && !all ? " fl-extra" : "") + '" data-row="' + esc(rk) + '"' + (openRows.has(rk) ? " open" : "") + ">" +
          '<summary><span class="fl-faces">' + faces + "</span>" +
          '<span class="fl-end' + (timeMode === "depart" ? " fl-pick" : "") + '"><b>' + clock(l.depart) + "</b><span>" + esc(city(l.from)) + "</span></span>" +
          '<span class="fl-mid"><i></i>' + plane + "<i></i><span>" + esc(l.flight || "") + "</span></span>" +
          '<span class="fl-end' + (timeMode === "arrive" ? " fl-pick" : "") + '"><b>' + clock(l.arrive) + "</b><span>" + esc(city(l.to)) + "</span></span>" +
          '<span class="fl-date">' + esc(mmdd(l.date)) + "</span></summary>" +
          '<div class="fl-detail"><div class="chips">' + chips(r.people) + "</div>" + leg(key === "out" ? "Going" : "Coming home", l) + pairNote + (del ? '<p class="meta">' + del + "</p>" : "") + "</div></details>";
      }).join("");
      const more = list.length > 3 ? '<button type="button" class="fl-all" data-seeall="' + id + '">' + (all ? "Show less" : "See all") + " ›</button>" : "";
      return '<section class="fl-card"><header><span class="fl-icon">' + plane + "</span><h3>" + (key === "out" ? "Flights to " + esc(apCode(list[0].l.to)) : "Flights home") + '</h3><span class="fl-count">' + list.length + (list.length === 1 ? " flight" : " flights") + "</span>" + more + "</header>" + body + "</section>";
    };
    const modeBar = groups.length ? '<div class="time-mode" role="group" aria-label="Sort flights by"><span>Sort by</span>' +
      [["depart", "Departure time"], ["arrive", "Arrival time"]].map(([k, t]) => '<button type="button" data-timemode="' + k + '" class="' + (timeMode === k ? "on" : "") + '" aria-pressed="' + (timeMode === k) + '">' + t + "</button>").join("") + "</div>" : "";
    $("flight-timeline").innerHTML = modeBar + flightList("out") + flightList("back") + notYet + dayLines();
  }
  const openRows = new Set(), seeAll = new Set();

  // ---------- Flight upload ----------
  const LEG_FIELDS = ["flight", "date", "depart", "from", "arrive", "to", "via"];
  function fillLeg(prefix, l) {
    for (const k of LEG_FIELDS) $(prefix + k).value = (l && l[k]) || "";
  }
  function readLeg(prefix) {
    const l = {};
    for (const k of LEG_FIELDS) l[k] = $(prefix + k).value.trim();
    return l.flight || l.date ? l : null;
  }
  function openFlight(prefill, hint) {
    $("fl-hint").textContent = hint || "";
    $("fl-hint").hidden = !hint;
    fillLeg("fo-", prefill.out);
    fillLeg("fb-", prefill.back);
    for (const box of $("fl-people").querySelectorAll("input")) box.checked = box.value === me;
    $("fl-error").hidden = true;
    $("flight-dialog").showModal();
  }

  function wireFlights() {
    $("fl-people").innerHTML = people.map((p) =>
      '<label class="pick"><input type="checkbox" value="' + esc(p.id) + '">' + av(p.id) + "<span>" + esc(p.name) + (p.guest ? " <small>(dinner)</small>" : "") + "</span></label>").join("");
    $("flight-manual-btn").addEventListener("click", () => openFlight({}, ""));
    $("fl-cancel").addEventListener("click", () => $("flight-dialog").close());
    $("flight-input").addEventListener("change", async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      const status = $("flight-status");
      status.hidden = false;
      status.className = "ai-status";
      status.textContent = "Reading your flight…";
      try {
        const img = await shrinkImage(file);
        if (!Store.canReadFlights) {
          status.hidden = true;
          openFlight({}, "Reading screenshots is off in demo mode. Type the flight details.");
          return;
        }
        const r = await Store.readFlight({ data: img.data, mediaType: img.mediaType });
        status.hidden = true;
        let hint = r.readable ? "The AI read this from your screenshot. Check it and tick everyone on this booking, then tap Save." : "The AI couldn't read this screenshot clearly. Please type the details.";
        if (r.passengerCount > 1) hint += " It lists " + r.passengerCount + " passengers.";
        openFlight({ out: r.out, back: r.back }, hint);
      } catch (e) {
        status.className = "ai-status error";
        status.textContent = "Couldn't read that screenshot: " + e.message + " You can type the flight in by hand.";
      }
    });
    $("flight-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const err = $("fl-error");
      const who = Array.from($("fl-people").querySelectorAll("input:checked")).map((b) => b.value);
      const out = readLeg("fo-"), back = readLeg("fb-");
      if (!who.length) { err.textContent = "Tick who is on this flight."; err.hidden = false; return; }
      if (!out && !back) { err.textContent = "Add at least the flight number or date."; err.hidden = false; return; }
      try {
        uploadedFlights.push(await Store.addFlight({ people: who, out, back, createdBy: me || null }));
        $("flight-dialog").close();
        renderAll();
      } catch (e) {
        err.textContent = "Couldn't save: " + e.message;
        err.hidden = false;
      }
    });
    document.addEventListener("click", async (ev) => {
      const id = ev.target.getAttribute && ev.target.getAttribute("data-delflight");
      if (!id) return;
      if (!window.confirm("Remove this uploaded flight?")) return;
      try {
        await Store.removeFlight(id);
        uploadedFlights = uploadedFlights.filter((f) => f.id !== id);
        renderAll();
      } catch (e) {
        window.alert("Couldn't remove: " + e.message);
      }
    });
  }

  // ---------- List cards (cars, rooms) ----------
  const PERSON_SVG = '<svg class="ls-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5z"/></svg>';
  const LIST_ICONS = {
    car: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h.5A1.5 1.5 0 0 1 21 12.5V17h-2v1.5a1 1 0 0 1-2 0V17H7v1.5a1 1 0 0 1-2 0V17H3v-4.5A1.5 1.5 0 0 1 4.5 11zm2.1 0h9.8l-1.1-3.4a1 1 0 0 0-.9-.6H9.1a1 1 0 0 0-.9.6z"/></svg>',
    room: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h2v6h14a2 2 0 0 1 2 2v4h-2v-2H5v2H3zm5 1a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zm4 1h5a3 3 0 0 1 3 3h-8z"/></svg>'
  };
  const listHead = (kind, title, count) => '<section class="ls-card ls-' + kind + '"><header><span class="ls-icon">' + LIST_ICONS[kind] + "</span><h3>" + title + '</h3><span class="fl-count">' + count + "</span></header>";
  // Up to 4 overlapping photos, then "+N".
  const stack = (list) => {
    const shown = list.length > 4 ? list.slice(0, 3) : list;
    return shown.map((id) => av(id)).join("") + (list.length > 4 ? '<span class="fl-more-n">+' + (list.length - 3) + "</span>" : "");
  };
  // A simple side-view SUV, a different paint per car.
  const PAINTS = ["#c9ced6", "#2b2f36", "#3b6fd1", "#b9463c", "#e7e3da", "#4b7a5a"];
  const carPic = (i) => {
    const c = PAINTS[i % PAINTS.length], dark = i % PAINTS.length === 1;
    return '<svg viewBox="0 0 120 60" aria-hidden="true">' +
      '<ellipse cx="60" cy="53" rx="52" ry="4" fill="rgba(0,0,0,0.12)"/>' +
      '<path d="M8 40c0-6 3-9 9-10l14-3 12-11c3-3 6-4 11-4h28c5 0 8 2 11 5l9 10 8 2c5 1 8 4 8 9v6c0 2-1 3-3 3H11c-2 0-3-1-3-3z" fill="' + c + '"/>' +
      '<path d="M45 17l-9 10h30V15H54c-4 0-7 0-9 2zM70 15v12h29l-7-8c-2-3-5-4-9-4z" fill="' + (dark ? "#5b6472" : "#1d2733") + '" opacity="0.85"/>' +
      '<rect x="66" y="15" width="4" height="12" fill="' + c + '"/>' +
      '<rect x="9" y="38" width="7" height="3" rx="1.5" fill="#f4d27a"/><rect x="104" y="37" width="7" height="3" rx="1.5" fill="#d9534f"/>' +
      '<circle cx="31" cy="46" r="9" fill="#1b1e23"/><circle cx="31" cy="46" r="4.5" fill="#aab1bb"/>' +
      '<circle cx="91" cy="46" r="9" fill="#1b1e23"/><circle cx="91" cy="46" r="4.5" fill="#aab1bb"/></svg>';
  };
  const bedCount = (beds) => {
    const m = /(\d+)\s+(king|queen|double|single|twin|full)/i.exec(beds || "");
    if (!m) return 0;
    return /single|twin/i.test(m[2]) ? Number(m[1]) : Number(m[1]) * 2;
  };
  // A bed drawn from above: one wide bed, or two narrow ones.
  const bedPic = (beds) => {
    const two = /^\s*2\s+(single|twin)/i.test(beds || ""), wide = /king/i.test(beds || "") ? 1 : /queen/i.test(beds || "") ? 0.9 : 0.8;
    const one = (x, w) => '<rect x="' + x + '" y="10" width="' + w + '" height="44" rx="5" fill="#fff" stroke="#c9d3e3" stroke-width="2"/>' +
      '<rect x="' + x + '" y="10" width="' + w + '" height="10" rx="5" fill="#8fa9d9"/>' +
      '<rect x="' + (x + 4) + '" y="22" width="' + (w - 8) + '" height="7" rx="3" fill="#e9eef7"/>' +
      '<rect x="' + x + '" y="33" width="' + w + '" height="21" rx="5" fill="#b9cbee"/>';
    if (two) return '<svg viewBox="0 0 120 60" aria-hidden="true">' + one(26, 30) + one(64, 30) + "</svg>";
    const w = Math.round(64 * wide);
    return '<svg viewBox="0 0 120 60" aria-hidden="true">' + one(60 - w / 2, w) + "</svg>";
  };

  function renderRooms() {
    const a = T.airbnb;
    $("airbnb-title").textContent = (a.name || "Airbnb") + " rooms";
    const meta = [];
    if (a.address) meta.push(esc(a.address));
    if (a.checkIn) meta.push("Check in " + esc(a.checkIn));
    if (a.checkOut) meta.push("Check out " + esc(a.checkOut));
    if (a.link) meta.push('<a href="' + esc(a.link) + '" target="_blank" rel="noopener">Listing</a>');
    meta.push("Split evenly between all " + ids.length + " of us");
    if (a.total) { meta.push(fmt(Math.round(a.total * 100)) + " total"); meta.push("About " + fmt(Math.round(a.total * 100 / ids.length)) + " each"); }
    $("airbnb-meta").innerHTML = bullets(meta.map((m) => ({ html: m }))) + lodgingBlock();
    const rr = tripRange();
    const stay = rr ? '<div class="ls-stay"><div><span class="label">Check in</span><b>' + esc(fmtDate(isoOf(rr.start))) + "</b>" + (a.checkIn ? "<span>" + esc(a.checkIn) + "</span>" : "") + '</div><div class="ls-stay-n">' + Math.round((rr.end - rr.start) / 864e5) + " nights</div><div><span class=\"label\">Check out</span><b>" + esc(fmtDate(isoOf(rr.end))) + "</b>" + (a.checkOut ? "<span>" + esc(a.checkOut) + "</span>" : "") + "</div></div>" : "";
    $("room-cards").innerHTML = listHead("room", "Bedrooms", a.rooms.length + (a.rooms.length === 1 ? " room" : " rooms")) + stay + a.rooms.map((r, i) => {
      const rk = "room|" + i, cap = bedCount(r.beds);
      return '<details class="ls-row' + (r.people.includes(me) ? " ls-me" : "") + '" data-row="' + rk + '"' + (openRows.has(rk) ? " open" : "") + ">" +
        '<summary><span class="ls-pic ls-bed">' + bedPic(r.beds) + "</span>" +
        '<span class="ls-main"><b>' + esc(r.name) + (r.people.includes(me) ? ' <em class="ls-tag">Yours</em>' : "") + "</b>" +
        '<span class="ls-sub">' + esc(r.beds) + "</span></span>" +
        '<span class="ls-side"><span class="ls-faces">' + stack(r.people) + "</span>" +
        '<span class="ls-stats">' + PERSON_SVG + r.people.length + (cap ? "/" + cap : "") + "</span></span></summary>" +
        '<div class="ls-detail"><div class="chips">' + chips(r.people) + "</div>" + (r.plan ? '<p class="meta">' + esc(r.plan) + "</p>" : "") + "</div></details>";
    }).join("") + "</section>";
  }

  // "Thu Jan 21, 2:00 PM · Avis, SLC airport" -> { when: ms or null, day, time, place }
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function parseRental(text) {
    if (!text) return null;
    const out = { raw: text, day: "", time: "", place: "", when: null };
    const dm = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{1,2}:\d{2}\s*[AP]M))?/i.exec(text);
    const tripYear = Number(((T.flights || [])[0] && T.flights[0].out && T.flights[0].out.date || "").slice(0, 4)) || new Date().getFullYear();
    if (dm) {
      const mo = MONTHS[dm[1].slice(0, 3).toLowerCase()], d = Number(dm[2]);
      const iso = tripYear + "-" + String(mo + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
      out.day = fmtDate(iso);
      out.time = dm[3] ? dm[3].toUpperCase().replace(/\s*([AP]M)/, " $1") : "";
      const mins = toMin(out.time);
      out.when = new Date(tripYear, mo, d, 0, mins == null ? 12 * 60 : mins).getTime();
      out.dayIso = iso;
    }
    const parts = text.split(" · ");
    out.place = parts.length > 1 ? parts.slice(1).join(" · ") : text;
    return out;
  }
  const CAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h.5A1.5 1.5 0 0 1 21 12.5V17h-2v1.5a1 1 0 0 1-2 0V17H7v1.5a1 1 0 0 1-2 0V17H3v-4.5A1.5 1.5 0 0 1 4.5 11zm2.1 0h9.8l-1.1-3.4a1 1 0 0 0-.9-.6H9.1a1 1 0 0 0-.9.6zM6.5 15a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zm11 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"/></svg>';

  // Cars as set up, before anyone switched; switches are applied on top.
  const baseCars = (T.cars || []).map((c) => Object.assign({}, c, { people: c.people.slice() }));
  let lastMoves = {}, drivers = {};
  function applyCarMoves(moves) {
    moves = lastMoves = moves || {};
    T.cars = baseCars.map((c) => Object.assign({}, c, { people: c.people.filter((id) => !moves[id] || moves[id] === c.name) }));
    for (const [id, to] of Object.entries(moves)) {
      const c = T.cars.find((x) => x.name === to);
      if (c && !c.people.includes(id)) c.people.push(id);
    }
    // Driver picked on the page wins over the one in setup ("" means not decided).
    for (const c of T.cars) if (Object.prototype.hasOwnProperty.call(drivers || {}, c.name)) c.driver = drivers[c.name] || "";
  }
  async function pickDriver(i, id) {
    const c = T.cars[i];
    if (!c) return;
    try {
      drivers = await Store.setDriver(c.name, id);
      applyCarMoves(lastMoves);
      renderAll();
    } catch (e) { alert("Couldn't save the driver: " + e.message); renderAll(); }
  }
  async function moveMe(toIdx) {
    const from = T.cars.find((c) => c.people.includes(me)), to = T.cars[toIdx];
    if (!from || !to || from === to) return;
    const seats = Math.max(to.seats || 5, 0);
    if (to.people.length >= seats) { alert(to.name + " is full."); return; }
    const old = carBills(from).filter((e) => (e.participants || []).includes(me));
    if (!confirm("Switch " + nameOf(me) + " from " + from.name + " to " + to.name + "?" +
      (old.length ? "\n\nBills already added for " + from.name + " stay split the way they are. New " + to.name + " bills will include you." : ""))) return;
    try {
      applyCarMoves(await Store.moveCar(me, to.name));
      renderAll();
    } catch (e) { alert("Couldn't switch cars: " + e.message); }
  }

  // ---------- Luggage and lodging ----------
  let bagsBy = {}, carTypes = {}, lodging = null;
  function setExtras(ex) {
    ex = ex || {};
    if (ex.bags) bagsBy = ex.bags;
    if (ex.carTypes) carTypes = ex.carTypes;
    if ("lodging" in ex) lodging = ex.lodging;
  }
  const bagsOf = (id) => Object.assign({ ski: Luggage.DEFAULT_SKI, suitcases: Luggage.DEFAULT_SUITCASES }, bagsBy[id] || {});
  const carBody = (c) => carTypes[c.name] || Luggage.guess([c.model, c.note].filter(Boolean).join(" "));
  function carFit(c) {
    const ski = c.people.reduce((t, id) => t + bagsOf(id).ski, 0);
    const suit = c.people.reduce((t, id) => t + bagsOf(id).suitcases, 0);
    return Luggage.check(carBody(c), c.seats || null, c.people.length, ski, suit);
  }
  const typeTitle = (b) => Luggage.TITLES[b] || b;
  const hhmm = (t) => { const m = toMin(t); return m == null ? null : String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const ampm = (h) => { const [a, b] = h.split(":").map(Number); return (a % 12 || 12) + ":" + String(b).padStart(2, "0") + " " + (a < 12 ? "AM" : "PM"); };
  const durTxt = (m) => m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
  const bullets = (items) => items.length ? '<ul class="bl">' + items.map((x) => "<li" + (x.cls ? ' class="' + x.cls + '"' : "") + ">" + x.html + "</li>").join("") + "</ul>" : "";

  function fitBlock(c, i) {
    const r = carFit(c), type = carBody(c), seats = Math.max(c.seats || 0, c.people.length);
    const head = { fits: ["ok", "✓", "Everything fits"], tight: ["warn", "!", "Tight fit"], over: ["bad", "⚠", "Doesn't fit"] }[r.status];
    const items = [
      { html: r.people + (r.people === 1 ? " person" : " people") + " · " + r.skiBags + (r.skiBags === 1 ? " ski or snowboard bag" : " ski or snowboard bags") + (r.suitcases ? " · " + r.suitcases + (r.suitcases === 1 ? " suitcase" : " suitcases") : "") }
    ];
    if (r.layout) {
      const l = r.layout;
      if (l.foldedSeats) items.push({ html: l.foldedSeats === 1 ? "Fold down 1 back seat for the long bags" : "Fold down " + l.foldedSeats + " back seats for the long bags", cls: r.status === "tight" ? "warn" : "" });
      const freeSeats = l.seats - r.people, freeBags = l.skiBags + l.suitcases - r.skiBags - r.suitcases;
      items.push(r.status === "tight" ? { html: "No room for more people or bags", cls: "warn" } : { html: "Room left: " + freeSeats + (freeSeats === 1 ? " seat, " : " seats, ") + freeBags + (freeBags === 1 ? " bag" : " bags"), cls: "ok" });
    } else {
      if (r.people > (c.seats || 5)) items.push({ html: "More people than seats (" + (c.seats || 5) + ")", cls: "bad" });
      else items.push({ html: "This " + typeTitle(type) + " takes about " + r.maxPeopleWithSkiBags + " people with a ski bag each", cls: "bad" });
      if (r.carsNeeded < 10) items.push({ html: "Book " + r.carsNeeded + " cars like this", cls: "bad" });
      if (r.biggerTypes.length) items.push({ html: "Or one bigger car: " + r.biggerTypes.map(typeTitle).join(", ") });
    }
    const opts = Object.keys(Luggage.TITLES).map((b) => '<option value="' + b + '"' + (b === type ? " selected" : "") + ">" + typeTitle(b) + (b === type && !carTypes[c.name] ? " (guessed)" : "") + "</option>").join("");
    let mine = "";
    if (me && c.people.includes(me)) {
      const b = bagsOf(me);
      const step = (k, label, v) => '<div class="bag-step"><span>' + label + '</span><button type="button" class="step" data-bag="' + k + '" data-d="-1" aria-label="One fewer"' + (v <= 0 ? " disabled" : "") + '>−</button><b>' + v + '</b><button type="button" class="step" data-bag="' + k + '" data-d="1" aria-label="One more"' + (v >= 6 ? " disabled" : "") + ">+</button></div>";
      mine = '<div class="my-bags"><span class="label">Your bags</span>' + step("ski", "Ski or snowboard bags", b.ski) + step("suitcases", "Big suitcases", b.suitcases) + "</div>";
    }
    return '<div class="fit fit-' + head[0] + '"><div class="fit-head"><span class="fit-ico">' + head[1] + "</span><b>" + head[2] + "</b></div>" + bullets(items) +
      '<label class="car-driver"><span>Car type</span><select data-cartype="' + i + '">' + opts + "</select></label>" + mine + "</div>";
  }

  // Drive from the pick-up spot to where we stay, and when you'd get there.
  // Same rule as the app (TripCore ArriveAt): pick-up time + 30 min at the counter + drive, rounded up to 5 min.
  const PICKUP_BUFFER = 30;
  function pickupDriveItems(c, up) {
    const d = lodging && lodging.pickupDrive && lodging.pickupDrive[c.name];
    if (!up || !d || d.minutes == null) return [];
    const items = [{ html: "Drive to where we stay: about " + durTxt(d.minutes) + " (normal traffic)" }];
    const start = toMin(up.time);
    if (start == null) { items.push({ html: "Add the pick-up time to see when you'll arrive" }); return items; }
    let t = start + PICKUP_BUFFER + d.minutes;
    t += (5 - t % 5) % 5;
    const nextDay = t >= 24 * 60;
    if (nextDay) t -= 24 * 60;
    const hm = String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
    items.push({ html: "Arrive around " + ampm(hm) + (nextDay ? " the next day" : ""), cls: "key" });
    items.push({ html: "Includes " + PICKUP_BUFFER + " min to get the car" });
    const ciText = (/(\d{1,2}:\d{2}\s*[AP]M)/i.exec((T.airbnb && T.airbnb.checkIn) || "") || [])[1];
    const ci = ciText != null ? toMin(ciText.toUpperCase().replace(/\s*([AP]M)/, " $1")) : null;
    if (ci != null && !nextDay && t < ci) items.push({ html: "Check-in is " + ampm(hhmm(ciText.toUpperCase().replace(/\s*([AP]M)/, " $1"))), cls: "warn" });
    return items;
  }

  function leaveBlock(c, i, down) {
    const items = [];
    const d = lodging && lodging.drive && lodging.drive[c.name];
    const typedRet = lodging && lodging.returns && lodging.returns[c.name];
    const ret = typedRet || (down && hhmm(down.time));
    if (d && d.minutes != null) {
      items.push({ html: "Drive from where we stay: about " + durTxt(d.minutes) + (d.manual ? " (typed in)" : "") });
      if (!d.manual) items.push({ html: "Map estimate for normal traffic. Leave earlier if it snows" });
      if (ret) {
        const lb = Luggage.leaveBy(ret, d.minutes);
        if (lb) items.push({ html: "Leave by " + ampm(lb.time) + (lb.dayBefore ? " the night before" : ""), cls: "key" });
        items.push({ html: "Includes " + Luggage.RETURN_BUFFER + " min for gas and the return" });
      } else items.push({ html: "Add the return time below to see when to leave" });
    } else if (!lodging || !lodging.address) items.push({ html: 'Add the address of where we stay (<a href="#rooms">Airbnb</a>) to see the drive time' });
    else items.push({ html: "Couldn't find the drive time. Type it in below." });
    const val = d && d.minutes != null ? d.minutes : "";
    return '<div class="leave"><span class="label">Returning the car</span>' + bullets(items) +
      '<form class="drive-form" data-drive="' + i + '"><label><span>Return time</span><input type="time" name="ret" value="' + esc(ret || "") + '"></label><label><span>Drive time (min)</span><input type="number" name="min" inputmode="numeric" min="0" max="600" value="' + val + '" placeholder="e.g. 25"></label><button class="btn btn-small" type="submit">Save</button>' +
      (d && d.manual ? '<button class="link-btn" type="button" data-drive-auto="' + i + '">Use map estimate</button>' : "") + "</form></div>";
  }

  let lodgingNote = "", lodgingEditing = false;
  async function saveExtra(fn) {
    try { await fn(); } catch (e) { alert("Couldn't save: " + e.message); }
    renderAll();
  }
  function skiTip() {
    if (localStorage.getItem(KEY + ".hideSkiTip")) return "";
    return '<div class="ski-tip"><div class="fit-head"><span class="fit-ico">🎿</span><b>Leave room for ski bags</b><button type="button" class="link-btn" data-hide-tip>Hide</button></div>' +
      bullets([{ html: "We count 1 ski or snowboard bag per person" }, { html: "A 5-seat SUV fits about 3 people with 3 ski bags" }, { html: "4 or 5 people with ski bags: book 2 cars or a minivan" }, { html: "Change your bags inside your car if yours are different" }]) + "</div>";
  }
  function lodgingBlock() {
    const a = lodging && lodging.address;
    const editing = lodgingEditing || !a;
    const map = a ? ' · <a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a) + '" target="_blank" rel="noopener">Map</a>' : "";
    return '<div class="lodging"><div class="fit-head"><span class="fit-ico">🏠</span><b>Where we stay</b></div>' +
      (a && !editing ? '<p class="lodging-addr">' + esc(a) + map + ' · <button type="button" class="link-btn" data-lodging-edit>Change</button></p>' : "") +
      (editing ? '<form id="lodging-form" class="drive-form"><label class="grow"><span>Address</span><input id="lodging-address" type="text" autocomplete="street-address" placeholder="Street, city, state" value="' + esc(a || "") + '"></label><button class="btn btn-small btn-solid" type="submit">Save</button></form>' +
        '<label class="btn btn-small upload-btn lodging-photo-btn"><input id="lodging-photo" type="file" accept="image/*" hidden>Or upload a booking screenshot</label>' : "") +
      (lodgingNote ? '<p class="ai-status">' + esc(lodgingNote) + "</p>" : "") +
      bullets([{ html: "Used to work out the drive from each car's pick-up spot and to its return spot" }, { html: "Anyone on the trip can add or change it" }]) + "</div>";
  }

  function renderCars() {
    const now = window.TRIP_NOW ? new Date(window.TRIP_NOW).getTime() : Date.now();
    $("car-cards").innerHTML = skiTip() + listHead("car", "Cars", T.cars.length + (T.cars.length === 1 ? " car" : " cars")) + T.cars.map((c, i) => {
      const up = parseRental(c.pickup), down = parseRental(c.dropoff);
      let status = "", statusCls = "";
      if (up && up.when) {
        const days = Math.ceil((up.when - now) / 864e5);
        if (now < up.when) { status = days <= 1 ? "Pick-up tomorrow" : "Pick-up in " + days + " days"; statusCls = "soon"; }
        else if (down && down.when && now > down.when) { status = "Returned"; statusCls = "done"; }
        else { status = "On the road"; statusCls = "live"; }
      } else status = "Details to come";
      let span = "";
      if (up && up.dayIso && down && down.dayIso) {
        const n = Math.round((new Date(down.dayIso) - new Date(up.dayIso)) / 864e5);
        span = n === 1 ? "1 day" : n + " days";
      }
      const end = (label, r, right) => '<div class="pass-end' + (right ? " pass-right" : "") + '"><span class="pass-k">' + label + "</span>" +
        (r ? '<b class="pass-time">' + esc(r.time || (r.day ? r.day.split(",")[0] : "TBD")) + '</b><span class="pass-code">' + esc(r.time ? r.day : r.day ? r.day.split(", ").slice(1).join(", ") : "") + "</span>"
           : '<b class="pass-time tbd">TBD</b><span class="pass-code"></span>') + "</div>";
      const places = [up && up.place, down && down.place].filter(Boolean);
      const placeLine = bullets([up && up.place ? { html: "Pick up: " + esc(up.place) } : null].concat(pickupDriveItems(c, up), [down && down.place ? { html: "Return: " + esc(down.place) } : null]).filter(Boolean));
      // Seats: a seat per person (driver first), then empty seats.
      const seats = Math.max(c.seats || 0, c.people.length);
      const order = c.driver && c.people.includes(c.driver) ? [c.driver].concat(c.people.filter((p) => p !== c.driver)) : c.people.slice();
      let seatHtml = order.map((id) => '<span class="seat' + (id === me ? " seat-me" : "") + '"' + (id === me ? ' draggable="true" data-dragme="1"' : "") + ' title="' + esc(nameOf(id)) + '">' + av(id) + '<small>' + esc(nameOf(id)) + (id === c.driver ? " · driver" : "") + "</small></span>").join("");
      for (let k = order.length; k < seats; k++) seatHtml += '<span class="seat seat-empty"><i></i><small>free</small></span>';
      let switchHtml = "";
      if (me && c.people.includes(me) && T.cars.length > 1)
        switchHtml = '<div class="car-switch"><span>Switch to</span>' + T.cars.map((o, j) => o === c ? "" : '<button type="button" class="btn btn-small" data-moveto="' + j + '"' + (o.people.length >= (o.seats || 5) ? " disabled" : "") + ">" + esc(o.name) + (o.people.length >= (o.seats || 5) ? " (full)" : "") + "</button>").join("") +
          '<small>or drag your photo onto another car</small></div>';
      const bills = carBills(c);
      const total = bills.reduce((t, e) => t + e.amountCents, 0);
      const costs = c.people.length
        ? '<div class="car-costs"><div class="car-total"><span>Car costs so far</span><b>' + fmt(total) + "</b>" + (total ? "<em>about " + fmt(Math.round(total / c.people.length)) + " each</em>" : "") + "</div>" +
          (bills.length ? "<ul>" + bills.map((e) => "<li>" + esc(e.title || e.category) + " · " + fmt(e.amountCents) + " · paid by " + esc(nameOf(e.paidBy)) + "</li>").join("") + "</ul>" : "") +
          bullets([{ html: "Split only between the people in this car" }, { html: 'Added to <a href="#settle">who owes whom</a>' }]) +
          '<div class="car-actions"><button class="btn btn-small btn-solid" type="button" data-carbill="' + i + '">Upload rental or gas receipt</button>' +
          '<button class="btn btn-small" type="button" data-carmanual="' + i + '">Add by hand</button></div></div>'
        : "";
      const parts = (c.note || "").split(" · ");
      const model = parts.length > 1 ? parts[0] : "";
      const noteRest = parts.length > 1 ? parts.slice(1).join(" · ") : (c.note || "");
      const fit = carFit(c);
      const fitBadge = fit.status === "over" ? '<span class="fit-badge bad">Bags don\'t fit</span>' : fit.status === "tight" ? '<span class="fit-badge warn">Tight fit</span>' : "";
      const driverHtml = c.driver && c.people.includes(c.driver) ? av(c.driver) + "<span>" + esc(nameOf(c.driver)) + "</span>" : "<span>TBD</span>";
      const faces = stack(c.people);
      const rk = "car|" + i;
      return '<details class="ls-row car-card' + (c.people.includes(me) ? " ls-me" : "") + '" data-carcard="' + i + '" data-row="' + rk + '"' + (openRows.has(rk) ? " open" : "") + ">" +
        '<summary><span class="ls-pic">' + carPic(i) + "</span>" +
        '<span class="ls-main"><b>' + esc(c.name) + (model ? ' <em>' + esc(model) + "</em>" : "") + "</b>" +
        '<span class="ls-sub"><span class="ls-k">Driver</span>' + driverHtml + "</span>" + fitBadge + "</span>" +
        '<span class="ls-side"><span class="ls-faces">' + faces + "</span>" +
        '<span class="ls-stats">' + PERSON_SVG + c.people.length + "/" + seats + '<span class="car-status ' + statusCls + '">' + esc(status) + "</span></span></span></summary>" +
        '<div class="ls-detail">' + (noteRest ? '<div class="car-vehicle">' + bullets(noteRest.split(" · ").map((x) => ({ html: esc(x) }))) + "</div>" : "") +
        '<div class="pass"><div class="pass-body">' + end("Pick up", up, false) +
        '<div class="pass-mid">' + (span ? "<span>" + span + "</span>" : "") + '<div class="pass-line"><i></i>' + CAR_SVG + "</div></div>" +
        end("Drop off", down, true) + "</div></div>" + placeLine + leaveBlock(c, i, down) + fitBlock(c, i) +
        '<div class="seats-head"><span>Seats' + (c.plan ? " · " + esc(c.plan) : "") + '</span><span>' + c.people.length + " of " + seats + " taken</span></div>" +
        '<div class="seats">' + seatHtml + "</div>" +
        (c.people.length ? '<label class="car-driver"><span>Driver</span><select data-driver="' + i + '"><option value="">Not decided yet</option>' +
          c.people.map((id) => '<option value="' + esc(id) + '"' + (id === c.driver ? " selected" : "") + ">" + esc(nameOf(id)) + (id === me ? " (me)" : "") + "</option>").join("") + "</select></label>" : "") +
        switchHtml + costs + "</div></details>";
    }).join("") + "</section>";
  }

  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function carBills(c) {
    return entries.filter((e) => e.type !== "payment" && CAR_CATEGORIES.includes(e.category) && (e.title === c.name || sameSet(e.participants || [], c.people)));
  }

  // A bill that looks like one already added: same amount, dated within 3 days of each other.
  function findDuplicate(entry) {
    const day = (d) => (d ? new Date(d + "T12:00:00").getTime() / 864e5 : null);
    return entries.find((e) => e.type !== "payment" && e.amountCents === entry.amountCents &&
      (day(e.date) == null || day(entry.date) == null || Math.abs(day(e.date) - day(entry.date)) <= 3));
  }

  // ---------- Bill dialog ----------
  function quickGroups() {
    const g = [{ label: "Everyone", ids: ids.slice() }, { label: "Everyone + dinner guests", ids: allIds.slice() }];
    for (const c of T.cars) if (c.people.length) g.push({ label: c.name, ids: c.people.slice() });
    for (const r of T.airbnb.rooms) if (r.people.length) g.push({ label: r.name, ids: r.people.slice() });
    g.push({ label: "Clear", ids: [] });
    return g;
  }

  function defaultParticipants(category, paidBy) {
    if (CAR_CATEGORIES.includes(category)) {
      const car = T.cars.find((c) => c.people.includes(paidBy));
      if (car) return car.people.slice();
    }
    return ids.slice();
  }

  function setPicked(list) {
    for (const box of $("f-people").querySelectorAll("input")) box.checked = list.includes(box.value);
    updateSplitHint();
  }
  function picked() {
    return Array.from($("f-people").querySelectorAll("input:checked")).map((b) => b.value);
  }
  function updateSplitHint() {
    const n = picked().length;
    const cents = S.toCents($("f-amount").value);
    $("f-split-hint").textContent = n && cents > 0 ? n + " people · " + fmt(Math.round(cents / n)) + " each" : n ? n + " people" : "Pick at least one person.";
  }

  function openBill(prefill, hint) {
    prefill = prefill || {};
    $("bill-dialog-title").textContent = prefill.fromReceipt ? "Is this right?" : "Add a bill";
    $("bill-dialog-hint").textContent = hint || "";
    $("bill-dialog-hint").hidden = !hint;
    $("f-title").value = prefill.title || "";
    $("f-amount").value = prefill.amount != null ? prefill.amount : "";
    $("f-date").value = prefill.date || new Date().toISOString().slice(0, 10);
    const cat = T.categories.includes(prefill.category) ? prefill.category : "Other";
    $("f-category").value = cat;
    const payer = prefill.paidBy || me || ids[0];
    $("f-paidby").value = payer;
    setPicked(prefill.participants || defaultParticipants(cat, payer));
    const img = $("bill-preview");
    if (pendingImage) { img.src = pendingImage.url; img.hidden = false; } else { img.hidden = true; img.removeAttribute("src"); }
    $("bill-error").hidden = true;
    $("bill-dialog").showModal();
  }

  function wireDialogs() {
    for (const c of T.categories) $("f-category").add(new Option(catLabel(c), c));
    for (const p of people) {
      $("f-paidby").add(new Option(p.name, p.id));
      $("p-from").add(new Option(p.name, p.id));
      $("p-to").add(new Option(p.name, p.id));
    }
    $("f-people").innerHTML = people.map((p) =>
      '<label class="pick"><input type="checkbox" value="' + esc(p.id) + '">' + av(p.id) + "<span>" + esc(p.name) + (p.guest ? ' <small>(dinner)</small>' : "") + "</span></label>").join("");
    $("f-quick").innerHTML = quickGroups().map((g, i) => '<button type="button" class="btn btn-small" data-q="' + i + '">' + esc(g.label) + "</button>").join("");
    $("f-quick").addEventListener("click", (ev) => {
      const i = ev.target.getAttribute("data-q");
      if (i != null) setPicked(quickGroups()[Number(i)].ids);
    });
    $("f-people").addEventListener("change", updateSplitHint);
    $("f-amount").addEventListener("input", updateSplitHint);
    $("f-category").addEventListener("change", () => setPicked(defaultParticipants($("f-category").value, $("f-paidby").value)));

    $("manual-btn").addEventListener("click", () => { pendingImage = null; billContext = null; openBill({}); });
    $("receipt-label").addEventListener("click", () => { billContext = null; });
    $("bill-list").addEventListener("click", (ev) => {
      const sa = ev.target.closest("[data-seeall]");
      if (sa) { seeAll.has("bills") ? seeAll.delete("bills") : seeAll.add("bills"); renderBills(); }
    });
    for (const box of ["car-cards", "room-cards", "bill-list", "balances", "me-card"]) $(box).addEventListener("toggle", (ev) => {
      const r = ev.target.closest && ev.target.closest("[data-row]");
      if (r) r.open ? openRows.add(r.dataset.row) : openRows.delete(r.dataset.row);
    }, true);
    $("flight-timeline").addEventListener("toggle", (ev) => {
      const r = ev.target.closest && ev.target.closest("[data-row]");
      if (r) r.open ? openRows.add(r.dataset.row) : openRows.delete(r.dataset.row);
    }, true);
    $("flight-timeline").addEventListener("click", (ev) => {
      const sa = ev.target.closest("[data-seeall]");
      if (sa) { seeAll.has(sa.dataset.seeall) ? seeAll.delete(sa.dataset.seeall) : seeAll.add(sa.dataset.seeall); renderFlights(); return; }
      const tm = ev.target.closest("[data-timemode]");
      if (tm) { timeMode = tm.dataset.timemode; renderFlights(); return; }
      const pl = ev.target.closest("[data-plus]");
      if (pl) { const st = pl.closest(".dl-stop"); st.classList.toggle("show-all"); pl.setAttribute("aria-expanded", st.classList.contains("show-all")); }
    });
    $("flight-timeline").addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-day]");
      if (!t) return;
      pickedDay = t.dataset.day;
      renderFlights();
    });
    $("car-cards").addEventListener("change", (ev) => {
      const i = ev.target.getAttribute && ev.target.getAttribute("data-driver");
      if (i != null) pickDriver(Number(i), ev.target.value);
      const t = ev.target.getAttribute && ev.target.getAttribute("data-cartype");
      if (t != null) saveExtra(() => Store.setCarType(T.cars[Number(t)].name, ev.target.value).then((x) => { carTypes = x; }));
    });
    $("car-cards").addEventListener("click", (ev) => {
      const b = ev.target.closest && ev.target.closest("[data-bag]");
      if (b && me) {
        const cur = bagsOf(me), k = b.getAttribute("data-bag");
        const next = Object.assign({}, cur, { [k]: Math.max(0, Math.min(6, cur[k] + Number(b.getAttribute("data-d")))) });
        bagsBy[me] = next; renderAll(); // show it right away, then save
        saveExtra(() => Store.setBags(me, next.ski, next.suitcases).then((x) => { bagsBy = x; }));
        return;
      }
      const a = ev.target.closest && ev.target.closest("[data-drive-auto]");
      if (a) saveExtra(() => Store.setDrive(T.cars[Number(a.getAttribute("data-drive-auto"))].name, { minutes: null }).then((l) => (lodging && lodging.address ? Store.setLodging(lodging.address) : l)).then((l) => { lodging = l; }));
    });
    $("car-cards").addEventListener("submit", (ev) => {
      const f = ev.target.closest && ev.target.closest("[data-drive]");
      if (!f) return;
      ev.preventDefault();
      const v = f.querySelector('[name="min"]').value.trim(), rt = f.querySelector('[name="ret"]').value;
      if (v !== "" && !(Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 600)) { alert("Type the drive time in minutes, from 0 to 600."); return; }
      const c = T.cars[Number(f.getAttribute("data-drive"))], d = lodging && lodging.drive && lodging.drive[c.name];
      const patch = { returnAt: rt || "" };
      // Only save the minutes as typed-in if they changed from what's shown.
      if (String(d && d.minutes != null ? d.minutes : "") !== v) patch.minutes = v === "" ? null : Number(v);
      saveExtra(() => Store.setDrive(c.name, patch).then((l) => { lodging = l; }));
    });
    $("rooms").addEventListener("submit", (ev) => {
      const f = ev.target.closest && ev.target.closest("#lodging-form");
      if (!f) return;
      ev.preventDefault();
      const v = $("lodging-address").value.trim();
      lodgingNote = v ? "Finding the drive time…" : "";
      saveExtra(() => Store.setLodging(v).then((l) => { lodging = l; lodgingNote = ""; lodgingEditing = false; }));
    });
    $("rooms").addEventListener("click", (ev) => {
      if (ev.target.closest && ev.target.closest("[data-lodging-edit]")) { lodgingEditing = true; renderAll(); const i = $("lodging-address"); if (i) i.focus(); }
    });
    $("rooms").addEventListener("change", async (ev) => {
      if (ev.target.id !== "lodging-photo") return;
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      lodgingNote = "Reading the photo…"; renderAll();
      try {
        const img = await shrinkImage(file);
        const r = await Store.readLodging({ data: img.data, mediaType: img.mediaType });
        if (!r.readable || !r.address) { lodgingNote = "Couldn't find an address in that photo. Type it in instead."; lodgingEditing = true; renderAll(); return; }
        lodgingNote = "Found: " + r.address + ". Finding the drive time…"; renderAll();
        lodging = await Store.setLodging(r.address);
        lodgingNote = ""; lodgingEditing = false; renderAll();
      } catch (e) { lodgingNote = "Couldn't read that photo: " + e.message; lodgingEditing = true; renderAll(); }
    });
    for (const box of ["cars"]) $(box).addEventListener("click", (ev) => {
      if (ev.target.closest && ev.target.closest("[data-hide-tip]")) { localStorage.setItem(KEY + ".hideSkiTip", "1"); renderAll(); }
    });
    $("me-card").addEventListener("change", (ev) => {
      const x = ev.target.getAttribute && ev.target.getAttribute("data-pack");
      if (x == null || !me) return;
      const k = KEY + ".pack." + me;
      const list = JSON.parse(localStorage.getItem(k) || "[]").filter((y) => y !== x);
      if (ev.target.checked) list.push(x);
      localStorage.setItem(k, JSON.stringify(list));
      const n = $("me-card").querySelector(".me-pack .me-ready-n");
      if (n) n.textContent = PACK.filter((y) => list.includes(y)).length + " / " + PACK.length;
    });
    $("me-card").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-todo]");
      if (!b) return;
      if (b.dataset.todo === "item-photo") { billContext = null; $("receipt-input").click(); return; }
      if (b.dataset.todo === "item-hand") { pendingImage = null; billContext = null; openBill({ paidBy: me }); return; }
      if (b.dataset.todo === "flight") { $("flights").scrollIntoView({ behavior: "smooth" }); $("flight-input").click(); }
      if (b.dataset.todo === "car") { const btn = document.querySelector('[data-carbill="' + b.dataset.car + '"]'); if (btn) { $("cars").scrollIntoView({ behavior: "smooth" }); btn.click(); } }
    });
    $("car-cards").addEventListener("click", (ev) => {
      const mv = ev.target.closest("[data-moveto]");
      if (mv) moveMe(Number(mv.dataset.moveto));
    });
    $("car-cards").addEventListener("dragstart", (ev) => {
      if (!ev.target.closest || !ev.target.closest("[data-dragme]")) { ev.preventDefault(); return; }
      ev.dataTransfer.setData("text/plain", "me"); ev.dataTransfer.effectAllowed = "move";
      $("car-cards").classList.add("dragging");
    });
    $("car-cards").addEventListener("dragend", () => {
      $("car-cards").classList.remove("dragging");
      document.querySelectorAll(".car-card.drop-over").forEach((el) => el.classList.remove("drop-over"));
    });
    $("car-cards").addEventListener("dragover", (ev) => {
      const card = ev.target.closest("[data-carcard]");
      if (!card || !$("car-cards").classList.contains("dragging")) return;
      ev.preventDefault();
      document.querySelectorAll(".car-card.drop-over").forEach((el) => el !== card && el.classList.remove("drop-over"));
      card.classList.add("drop-over");
    });
    $("car-cards").addEventListener("drop", (ev) => {
      const card = ev.target.closest("[data-carcard]");
      if (!card) return;
      ev.preventDefault();
      card.classList.remove("drop-over");
      $("car-cards").classList.remove("dragging");
      moveMe(Number(card.dataset.carcard));
    });
    $("car-cards").addEventListener("click", (ev) => {
      const up = ev.target.getAttribute("data-carbill"), man = ev.target.getAttribute("data-carmanual");
      if (up == null && man == null) return; // a click anywhere else on the card
      const c = T.cars[Number(up != null ? up : man)];
      if (!c) return;
      const ctx = { people: c.people.slice(), category: "Car rental", title: c.name };
      if (up != null) { billContext = ctx; $("receipt-input").click(); }
      else { pendingImage = null; billContext = null; openBill({ participants: ctx.people, category: ctx.category, title: ctx.title }); }
    });
    $("bill-cancel").addEventListener("click", () => { pendingImage = null; $("bill-dialog").close(); });

    $("bill-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const amountCents = S.toCents($("f-amount").value);
      const participants = picked();
      const err = $("bill-error");
      if (!(amountCents > 0)) { err.textContent = "Enter the total amount."; err.hidden = false; return; }
      if (!participants.length) { err.textContent = "Pick at least one person to split with."; err.hidden = false; return; }
      const entry = {
        type: "bill",
        title: $("f-title").value.trim(),
        amountCents,
        date: $("f-date").value,
        category: $("f-category").value,
        paidBy: $("f-paidby").value,
        participants,
        createdBy: me || null
      };
      const dup = findDuplicate(entry);
      if (dup && !window.confirm("This looks like a bill that's already added: “" + (dup.title || dup.category) + "”, " + fmt(dup.amountCents) +
          (dup.date ? " on " + dup.date : "") + ", paid by " + nameOf(dup.paidBy) + ".\n\nAdd it anyway? Tap Cancel if it's the same bill, so nobody pays twice.")) return;
      $("bill-save").disabled = true;
      try {
        const image = pendingImage ? { data: pendingImage.data, mediaType: pendingImage.mediaType } : null;
        entries.push(await Store.add(entry, image));
        pendingImage = null;
        $("bill-dialog").close();
        renderAll();
      } catch (e) {
        err.textContent = "Couldn't save: " + e.message;
        err.hidden = false;
      } finally {
        $("bill-save").disabled = false;
      }
    });

    $("receipt-input").addEventListener("change", async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      const status = $("ai-status");
      status.hidden = false;
      status.className = "ai-status";
      status.textContent = "Reading your receipt…";
      try {
        pendingImage = await shrinkImage(file);
        let prefill = { fromReceipt: true };
        let hint = "";
        if (Store.canReadReceipts) {
          const r = await Store.readReceipt({ data: pendingImage.data, mediaType: pendingImage.mediaType });
          prefill = {
            fromReceipt: true,
            title: r.merchant || "",
            amount: r.total != null ? Number(r.total).toFixed(2) : "",
            date: r.date || "",
            category: r.category || "Other"
          };
          hint = r.readable === false
            ? "The AI couldn't read this receipt clearly. Please type the amount."
            : "The AI read this from your photo. Check the total and who shares it, then tap Add.";
          if (r.currency && r.currency !== (T.currency || "USD")) hint += " Note: the receipt looks like it's in " + r.currency + ".";
        } else {
          hint = "Receipt reading is off in demo mode. Type the total from the photo.";
        }
        status.hidden = true;
        if (billContext) {
          prefill.participants = billContext.people;
          if (!CAR_CATEGORIES.includes(prefill.category)) prefill.category = billContext.category;
          if (!prefill.title) prefill.title = billContext.title;
          hint += " It will be split only between the people in " + billContext.title + ".";
          billContext = null;
        }
        openBill(prefill, hint);
      } catch (e) {
        status.className = "ai-status error";
        status.textContent = "Couldn't read that receipt: " + e.message + " You can still add it by hand.";
        if (pendingImage) {
          const ctx = billContext || {};
          billContext = null;
          openBill({ fromReceipt: true, participants: ctx.people, category: ctx.category, title: ctx.title }, "Type the total from the photo.");
        }
      }
    });

    // Payments
    $("payment-btn").addEventListener("click", () => openPayment(me || ids[0], "", ""));
    $("pay-cancel").addEventListener("click", () => $("pay-dialog").close());
    $("pay-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const from = $("p-from").value, to = $("p-to").value;
      const amountCents = S.toCents($("p-amount").value);
      const err = $("pay-error");
      if (from === to) { err.textContent = "Pick two different people."; err.hidden = false; return; }
      if (!(amountCents > 0)) { err.textContent = "Enter the amount."; err.hidden = false; return; }
      try {
        entries.push(await Store.add({ type: "payment", from, to, amountCents, date: new Date().toISOString().slice(0, 10), createdBy: me || null }));
        $("pay-dialog").close();
        renderAll();
      } catch (e) {
        err.textContent = "Couldn't save: " + e.message;
        err.hidden = false;
      }
    });

    document.addEventListener("click", async (ev) => {
      const paid = ev.target.getAttribute && ev.target.getAttribute("data-paid");
      if (paid) {
        const [from, to, cents] = paid.split("|");
        openPayment(from, to, (Number(cents) / 100).toFixed(2));
        return;
      }
      const del = ev.target.getAttribute && ev.target.getAttribute("data-del");
      if (del) {
        const e = entries.find((x) => x.id === del);
        const what = e && e.type === "payment" ? "this payment" : "“" + (e ? e.title : "this bill") + "”";
        if (!window.confirm("Delete " + what + "? Everyone's balances will update.")) return;
        try {
          await Store.remove(del);
          entries = entries.filter((x) => x.id !== del);
          renderAll();
        } catch (err) {
          window.alert("Couldn't delete: " + err.message);
        }
      }
    });
  }

  function openPayment(from, to, amount) {
    $("p-from").value = from;
    $("p-to").value = to || allIds.find((id) => id !== from);
    $("p-amount").value = amount;
    $("pay-error").hidden = true;
    $("pay-dialog").showModal();
  }

  // Resize to at most 1600px and re-encode as JPEG so uploads stay small (phone photos are huge).
  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1600;
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        resolve({ data: dataUrl.split(",")[1], mediaType: "image/jpeg", url: dataUrl });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file isn't a photo this browser can open (try a JPG or PNG screenshot).")); };
      img.src = url;
    });
  }

  init();
};
