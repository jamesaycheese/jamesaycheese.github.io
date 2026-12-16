# Snowboard trip API

Backend for `/snowboard/`. It stores the shared bills and reads receipt photos with Claude.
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
4. Put that URL in `snowboard/config.js` as `apiBase`, commit, and push.

## What it does

| Route | What |
|---|---|
| `GET /api/entries` | All bills and payments |
| `POST /api/entries` | Add a bill or payment (optionally with the receipt photo) |
| `DELETE /api/entries/:id` | Delete one |
| `GET /api/receipts/:id` | The saved receipt photo |
| `POST /api/read-receipt` | Claude reads a photo and returns merchant, total, date and category |

Every route needs the trip code (`X-Trip-Code` header). Data lives in one Durable Object,
so everyone sees a new bill right away. Receipt reading uses `claude-opus-5-5` at low effort,
with Anthropic's server-side fallback turned on so a rare refusal is retried on another model.
