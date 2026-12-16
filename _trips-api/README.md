# Trips API

Backend for every trip page under `/trips/`. It stores the shared bills and reads receipt photos with Claude.
GitHub Pages can only serve static files, so this runs as a free Cloudflare Worker.
(The folder starts with `_`, so GitHub Pages does not publish it.)

## One-time setup (about 10 minutes)

1. Make a free Cloudflare account at https://dash.cloudflare.com/sign-up.
2. Get an Anthropic API key at https://console.anthropic.com (Settings → API keys).
   Reading one receipt costs well under a cent.
3. In this folder:

   ```bash
   npm install
   npx wrangler login                          # opens the browser
   npx wrangler secret put TRIP_CODE           # pick the code you'll share in the group chat
   npx wrangler secret put ANTHROPIC_API_KEY   # paste the key from step 2
   npx wrangler deploy
   ```

   `deploy` prints a URL like `https://snowboard-trip-api.<you>.workers.dev`.
4. Put that URL in each trip's `config.js` as `apiBase`, commit, and push.

To give a trip its own code, set `TRIP_CODES` to JSON such as `{"snowboard-2027":"pinecone","japan-2027":"sakura"}`
(`npx wrangler secret put TRIP_CODES`). Trips not listed there use `TRIP_CODE`.

## What it does

| Route | What |
|---|---|
| `GET /api/trips/:trip/entries` | All bills and payments for that trip |
| `POST /api/trips/:trip/entries` | Add a bill or payment (optionally with the receipt photo) |
| `DELETE /api/trips/:trip/entries/:id` | Delete one |
| `GET /api/trips/:trip/receipts/:id` | The saved receipt photo |
| `POST /api/trips/:trip/read-receipt` | Claude reads a photo and returns merchant, total, date and category |

Every route needs the trip code (`X-Trip-Code` header). Each trip's data lives in its own Durable Object,
so everyone sees a new bill right away. Receipt reading uses `claude-opus-5-5` at low effort,
with Anthropic's server-side fallback turned on so a rare refusal is retried on another model.

## Trip details (private)

Names, photos, rooms, cars and flights are not in this public repo. They live on the backend
and only load after someone enters the trip code. To change them:

1. Edit `setup.json` in the trip's private folder on James's Mac
   (`_trips-api/private/<trip>/`, ignored by git; photos go in its `avatars/` folder as `<person id>.jpg`).
2. Run `node tools/upload-setup.mjs <trip> private/<trip>` from `_trips-api/`.

The upload needs the `ADMIN_CODE` secret, kept in `_trips-api/.admin-code` on the Mac (also ignored by git).
