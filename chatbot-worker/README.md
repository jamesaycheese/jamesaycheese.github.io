# Site chatbot (RAG) backend

A small Cloudflare Worker that lets visitors ask questions about a website and
answers **only from that website's content**. The chat window on the site is
`js/chatbot.js`; this folder is the server side that keeps the API key secret.

## How it works

```
 Indexing (weekly, or on demand)
   crawl site pages ─► extract text ─► split into chunks ─► embed (Workers AI) ─► store in Vectorize

 Answering a question
   question ─► guardrails ─► embed ─► find closest chunks ─► too far? refuse (free)
                                                         └─► Claude Haiku answers from those chunks only
```

RAG = **R**etrieval-**A**ugmented **G**eneration: instead of pasting the whole
site into every prompt, we search for the few pieces of text that match the
question and send only those. That keeps each call small and cheap, and the
model can only see your content.

| File | What it does |
|---|---|
| `src/index.js` | Routes, input checks, cost guardrails, CORS |
| `src/rag.js` | Embeds the question, searches Vectorize, calls Claude |
| `src/indexer.js` | Crawls the site, extracts text with HTMLRewriter, stores vectors |
| `src/chunk.js` | Splits page text into ~900-character chunks with headings |
| `src/guard.js` | Durable Object with exact daily/monthly counters |
| `wrangler.jsonc` | Bindings and every tunable limit |

## Cost guardrails

| Guardrail | Default | Where |
|---|---|---|
| Daily spend cap (everyone) | $1 a day, resets 00:00 UTC | `DAILY_BUDGET_USD` |
| Questions per visitor | 20 a day | `PER_IP_DAILY_LIMIT` |
| Burst limit per visitor | 5 a minute | `ratelimits` |
| Question length | 300 characters | `MAX_QUESTION_CHARS` |
| Answer length | 350 tokens | `MAX_OUTPUT_TOKENS` |
| History sent back | last 4 messages | `MAX_HISTORY_MESSAGES` |
| Off-topic questions | refused before Claude is called | `MIN_SCORE` |
| Monthly backstop | $30 | `MONTHLY_BUDGET_USD` |
| Kill switch | on | `CHAT_ENABLED` = `"false"` turns it off |
| Only your site can call it | CORS allow-list | `ALLOWED_ORIGINS` |

Claude Haiku 5.5 costs $0.10 per million input tokens and $0.50 per million
output tokens, so one question costs about $0.0003 to $0.0005. $1 a day is
roughly 2,000 to 3,000 questions. Spend is an estimate from token counts;
also set a hard monthly limit in the Claude Console (step 3 below) as the
final backstop.

## Setup (one time)

You need Node.js 20+ on your computer.

1. **Cloudflare account**: sign up free at dash.cloudflare.com.
2. **Claude API key**: at platform.claude.com, add a payment method, then
   *API Keys* → *Create Key*. Copy it.
3. **Hard spend limit**: in the Claude Console go to *Settings → Limits* and
   set a monthly spend limit (for example $10).
4. In a terminal, from this folder:
   ```bash
   npm install
   npx wrangler login
   npx wrangler vectorize create jamesquantai-site --dimensions=768 --metric=cosine
   npx wrangler secret put ANTHROPIC_API_KEY      # paste the Claude key
   npx wrangler secret put ADMIN_TOKEN            # make up a long random password
   npx wrangler deploy
   ```
   `deploy` prints the Worker URL, like `https://jamesquantai-chatbot.<you>.workers.dev`.
5. Build the index (crawls the live site):
   ```bash
   curl -X POST https://<worker-url>/admin/reindex -H "Authorization: Bearer <ADMIN_TOKEN>"
   ```
6. Put the Worker URL in `js/chatbot.js` (`DEFAULT_ENDPOINT`). The chat button
   appears on the site once that is set.

Check usage any time:
```bash
curl https://<worker-url>/admin/usage -H "Authorization: Bearer <ADMIN_TOKEN>"
```

## Tuning

- **Off-topic filter**: each question logs its best match score
  (`npx wrangler tail`). If on-topic questions get refused, lower `MIN_SCORE`;
  if obvious off-topic ones reach Claude, raise it. Claude also declines
  off-topic questions on its own, so this filter mainly saves money.
- Change limits in `wrangler.jsonc` and run `npx wrangler deploy`.

## Reusing on another site (e.g. getretireclear.com)

1. Copy this folder and `js/chatbot.js`.
2. In `wrangler.jsonc`, change `name`, `SITE_URL`, `SITE_OWNER`,
   `ALLOWED_ORIGINS`, the Vectorize `index_name`, and the rate limiter
   `namespace_id` (any other number).
3. Create the new Vectorize index, set the two secrets, deploy, reindex.
4. Add `<script src="chatbot.js" data-endpoint="<new-worker-url>" defer></script>`
   to the site's pages. Optional: `data-title`, `data-intro`, `data-suggestions="A|B|C"`.

For an app (not a personal site), you may want to edit the system prompt in
`src/rag.js` so it speaks as the product rather than about a person.

## Local development

```bash
cp .dev.vars.example .dev.vars   # add your key
npm test                         # chunker unit tests
npm run dev                      # Workers AI and Vectorize run remotely, so you must be logged in
```
