// Trip setup. Edit this file to change names, rooms and cars.
// Everything money-related (bills, receipts, payments) lives in the backend, not here.
window.TRIP = {
  // Folder name of this trip; also keeps its bills separate from other trips on the backend.
  slug: "snowboard-2027",
  name: "Snowboard trip 2027",
  dates: "Salt Lake City · Thu Jan 21 – Mon Jan 25, 2027",
  currency: "USD",

  // Backend address (the Cloudflare Worker in /_trips-api), shared by all trips.
  // Leave empty to run the page in demo mode: bills are saved only in this browser
  // and the AI receipt reader is off.
  apiBase: "https://snowboard-trip-api.jameskwok2025.workers.dev",

  // Alphabetical. `id` must never change once bills exist; `name` can.
  // guest: true = not staying at the Airbnb or in the cars, but can be added to a bill (e.g. a dinner).
  people: [
    { id: "allan", name: "Allan" },
    { id: "david", name: "David", guest: true },
    { id: "derek", name: "Derek" },
    { id: "gaga",  name: "Gaga",  guest: true },
    { id: "happy", name: "Happy" },
    { id: "james", name: "James" },
    { id: "lee",   name: "Lee",   guest: true, note: "Not decided yet" },
    { id: "linda", name: "Linda" },
    { id: "mx",    name: "Mx" },
    { id: "vicky", name: "Vicky" },
    { id: "wency", name: "Wency" },
    { id: "zen",   name: "Zen" }
  ],

  couples: [
    ["happy", "linda"],
    ["wency", "allan"]
  ],

  // 5 bedrooms, 3 baths, near Big and Little Cottonwood canyons.
  // Rooms: fill `people` with ids once the Airbnb layout is known.
  airbnb: {
    name: "Salt Lake City Airbnb",
    total: 1328,          // total Airbnb cost, split evenly between everyone
    address: "",          // shown on the page if filled
    link: "",             // listing URL
    checkIn: "",          // e.g. "2027-01-15 4:00 PM"
    checkOut: "",
    rooms: [
      { name: "Bedroom 1", beds: "1 king bed",    plan: "Couple",      people: ["happy", "linda"] },
      { name: "Bedroom 2", beds: "1 double bed",  plan: "2 girls",     people: ["mx", "vicky"] },
      { name: "Bedroom 3", beds: "1 queen bed",   plan: "Couple",      people: ["allan", "wency"] },
      { name: "Bedroom 4", beds: "1 double bed",  plan: "1 guy",       people: ["james"] },
      { name: "Bedroom 5", beds: "2 single beds", plan: "2 guys",      people: ["derek", "zen"] }
    ]
  },

  // Flights: who flies together. Add one entry per group as flights come in.
  flights: [
    {
      name: "Flight group A",
      people: ["allan", "derek", "james", "vicky", "wency"],
      out:  { flight: "3970", from: "Chicago Midway (MDW)", to: "Salt Lake City (SLC)", date: "Thu Jan 21", depart: "10:05 AM", arrive: "12:40 PM" },
      back: { flight: "641",  from: "Salt Lake City (SLC)", to: "Chicago Midway (MDW)", date: "Mon Jan 25", depart: "12:30 PM", arrive: "4:35 PM" }
    },
    {
      name: "Flight group B",
      people: ["happy", "linda"],
      out:  { flight: "2657 + 1585", from: "Chicago Midway (MDW), change in Denver", to: "Salt Lake City (SLC)", date: "Thu Jan 21", depart: "10:00 AM", arrive: "2:50 PM" },
      back: { flight: "641",  from: "Salt Lake City (SLC)", to: "Chicago Midway (MDW)", date: "Mon Jan 25", depart: "12:30 PM", arrive: "4:35 PM" },
      note: "Same flight home as group A"
    },
    {
      name: "Flight group C",
      people: ["mx", "zen"],
      out:  { flight: "TBD", from: "", to: "Salt Lake City (SLC)", date: "Fri Jan 22", depart: "", arrive: "" },
      back: null,
      note: "Flight details to come"
    }
  ],

  // Cars: fill `people` (and driver) once flights are in.
  cars: [
    { name: "Car 1", plan: "1 couple, 1 girl, 1 guy", seats: 5, driver: "", people: ["allan", "derek", "vicky", "wency"],
      pickup: "SLC airport, Thu Jan 21, after flight 3970 from Midway lands at 12:40 PM",
      dropoff: "SLC airport, Mon Jan 25, for flight 641 to Midway at 12:30 PM",
      note: "All on flight group A, there and back" },
    { name: "Car 2", plan: "1 guy, 1 girl",           seats: 5, driver: "", people: ["mx", "zen"],
      pickup: "SLC airport, Fri Jan 22 (flight time to come)",
      dropoff: "",
      note: "Arrives a day later, so this rental is shorter" },
    { name: "Car 3", plan: "1 guy, 1 couple",         seats: 5, driver: "", people: ["happy", "james", "linda"],
      pickup: "SLC airport, Thu Jan 21, after Happy and Linda land at 2:50 PM",
      dropoff: "SLC airport, Mon Jan 25, for flight 641 to Midway at 12:30 PM",
      note: "James lands at 12:40 PM and picks up Happy and Linda at 2:50 PM" }
  ],

  categories: ["Airbnb", "Car rental", "Gas", "Lift tickets", "Gear rental", "Groceries", "Dinner & food", "Parking", "Other"]
};
