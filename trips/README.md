# Trips

One folder per trip, all using the same code in `shared/`.

- `shared/trip.js`, `shared/split.js`, `shared/trip.css`: the page logic, bill math and styles.
- `<trip>/index.html`: the page (same for every trip).
- `<trip>/config.js`: public settings only (slug, name, backend address). `slug` must match the folder name.
- Who is coming, photos, rooms, cars and flights are private: they're uploaded to the backend and
  only load after the trip code is entered. See `_trips-api/README.md`, "Trip details".

## Start a new trip

1. Copy `snowboard-2027/` to a new folder, e.g. `japan-2027/`.
2. In its `config.js`, set `slug: "japan-2027"` and the name. Keep `apiBase` the same: one backend
   serves every trip, and each trip's data stays separate.
   Put the people, rooms, cars and flights in a private `setup.json` and upload it (see `_trips-api/README.md`).
3. Add a card for it in `trips/index.html`.
4. Optional: give the trip its own code by setting the `TRIP_CODES` secret on the backend
   (see `_trips-api/README.md`). Otherwise it uses the shared `TRIP_CODE`.
