// Asks for the trip code first, then loads the trip details (people, rooms, cars, flights,
// photos) from the backend, so none of that is visible without the code.
(function () {
  "use strict";
  const T = window.TRIP;
  const $ = (id) => document.getElementById(id);
  const KEY = "trip." + (T.slug || "default");

  // Demo mode, or details written straight into config.js: nothing to fetch.
  if (!T.apiBase || T.people) { window.startTrip(); return; }

  const base = T.apiBase.replace(/\/$/, "") + "/api/trips/" + encodeURIComponent(T.slug);
  const form = $("gate-form");

  function showGate(message) {
    $("gate").hidden = false;
    $("content").hidden = true;
    $("gate-error").hidden = !message;
    $("gate-error").textContent = message || "";
    $("gate-code").disabled = false;
  }

  async function open(code) {
    $("gate-code").disabled = true;
    try {
      const res = await fetch(base + "/setup", { headers: { "X-Trip-Code": code } });
      if (res.status === 401) {
        localStorage.removeItem(KEY + ".code");
        return showGate(code ? "That code didn't work. Check the group chat and try again." : "");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
      localStorage.setItem(KEY + ".code", code);
      Object.assign(T, data.setup);
      form.removeEventListener("submit", onSubmit);
      $("gate-code").disabled = false;
      window.startTrip();
    } catch (e) {
      showGate("Couldn't load the trip: " + e.message);
    }
  }

  function onSubmit(ev) {
    ev.preventDefault();
    open($("gate-code").value.trim());
  }

  form.addEventListener("submit", onSubmit);
  const saved = localStorage.getItem(KEY + ".code");
  if (saved) open(saved); else showGate("");
})();
