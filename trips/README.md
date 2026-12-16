# Trips

One folder per trip, all using the same code in `shared/`.

- `shared/trip.js`, `shared/split.js`, `shared/trip.css`: the page logic, bill math and styles.
- `<trip>/index.html`: the page (same for every trip).
- `<trip>/config.js`: people, rooms, cars, flights. `slug` must match the folder name.
- `<trip>/avatars/<person id>.jpg`: profile photos (optional).

## Start a new trip

1. Copy `snowboard-2027/` to a new folder, e.g. `japan-2027/`.
2. In its `config.js`, set `slug: "japan-2027"`, the name, dates, people, rooms, cars and flights.
   Keep `apiBase` the same: one backend serves every trip, and each trip's bills stay separate.
3. Add a card for it in `trips/index.html`.
4. Optional: give the trip its own code by setting the `TRIP_CODES` secret on the backend
   (see `_trips-api/README.md`). Otherwise it uses the shared `TRIP_CODE`.
