// Public settings for this trip. Everything about who is coming (names, photos, rooms,
// cars, flights) is kept on the backend and only loads after someone enters the trip code.
// To change those, edit the private setup.json on James's Mac and re-upload it
// (see _trips-api/README.md, "Trip details").
window.TRIP = {
  // Folder name of this trip; also keeps its data separate from other trips on the backend.
  slug: "snowboard-2027",
  name: "Snowboard trip 2027",
  currency: "USD",

  // Backend address (the Cloudflare Worker in /_trips-api), shared by all trips.
  apiBase: "https://snowboard-trip-api.jameskwok2025.workers.dev",

  categories: ["Airbnb", "Car rental", "Gas", "Dinner", "Lunch", "Groceries", "Lift tickets", "Gear rental", "Parking", "Other"]
};
