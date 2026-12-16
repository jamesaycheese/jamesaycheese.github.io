// Uploads a trip's private details (people, photos, rooms, cars, flights) to the backend.
//
//   node tools/upload-setup.mjs <trip-slug> <folder>
//
// <folder> holds setup.json (or an old-style config.js to convert) and, optionally,
// avatars/<person id>.jpg. Keep that folder OFF GitHub: the repo is public.
// Needs ADMIN_CODE in the environment, or in a file named .admin-code next to wrangler.toml.
// TRIPS_API overrides the backend address.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [slug, dir] = process.argv.slice(2);
if (!slug || !dir) {
  console.error("Usage: node tools/upload-setup.mjs <trip-slug> <folder>");
  process.exit(1);
}

const KEYS = ["dates", "people", "couples", "airbnb", "cars", "flights"];
let setup;
const setupPath = path.join(dir, "setup.json");
const configPath = path.join(dir, "config.js");
if (fs.existsSync(setupPath)) {
  setup = JSON.parse(fs.readFileSync(setupPath, "utf8"));
} else if (fs.existsSync(configPath)) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(configPath, "utf8"), sandbox);
  setup = {};
  for (const k of KEYS) if (sandbox.window.TRIP[k] !== undefined) setup[k] = sandbox.window.TRIP[k];
  fs.writeFileSync(setupPath, JSON.stringify(setup, null, 2) + "\n");
  console.log("Wrote " + setupPath + " from config.js. Edit setup.json from now on.");
} else {
  console.error("No setup.json or config.js in " + dir);
  process.exit(1);
}

// Photos go inline as data URLs so they also stay behind the trip code.
const avatarDir = path.join(dir, "avatars");
setup.avatars = {};
if (fs.existsSync(avatarDir)) {
  for (const f of fs.readdirSync(avatarDir)) {
    const m = f.match(/^(.+)\.(jpe?g|png|webp)$/i);
    if (!m) continue;
    const type = m[2].toLowerCase() === "png" ? "image/png" : m[2].toLowerCase() === "webp" ? "image/webp" : "image/jpeg";
    setup.avatars[m[1]] = "data:" + type + ";base64," + fs.readFileSync(path.join(avatarDir, f)).toString("base64");
  }
}

const adminFile = path.join(here, "..", ".admin-code");
const admin = process.env.ADMIN_CODE || (fs.existsSync(adminFile) ? fs.readFileSync(adminFile, "utf8").trim() : "");
if (!admin) {
  console.error("Set ADMIN_CODE or create _trips-api/.admin-code");
  process.exit(1);
}
const api = (process.env.TRIPS_API || "https://snowboard-trip-api.jameskwok2025.workers.dev").replace(/\/$/, "");
const res = await fetch(api + "/api/trips/" + encodeURIComponent(slug) + "/setup", {
  method: "PUT",
  headers: { "Content-Type": "application/json", "X-Admin-Code": admin },
  body: JSON.stringify(setup)
});
const out = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error("Upload failed (" + res.status + "): " + (out.error || ""));
  process.exit(1);
}
console.log("Uploaded " + slug + ": " + out.people + " people, " + Object.keys(setup.avatars).length + " photos.");
