/**
 * Site chatbot Worker: the entry point.
 *
 * Routes
 *   POST /chat            a visitor's question -> { answer, sources }
 *   POST /admin/reindex   re-crawl the site and rebuild the vector index
 *                         (needs header  Authorization: Bearer <ADMIN_TOKEN>)
 *   GET  /admin/usage     today's and this month's counters (same header)
 *   GET  /health          quick check that the Worker is up
 *
 * A weekly cron (see wrangler.jsonc) also runs the re-index automatically.
 *
 * How one question flows (the "RAG" part is steps 4 to 6):
 *   1. Check the request comes from an allowed website (CORS).
 *   2. Validate the input: question length, history size.
 *   3. Cost guardrails: burst rate limit, 20 questions per visitor per day,
 *      $1 a day spend cap for everyone, monthly backstop.
 *   4. Embed the question (Workers AI turns it into a vector).
 *   5. Retrieve the closest chunks of site text from Vectorize.
 *   6. If nothing is close enough, refuse as off-topic (no Claude call, no cost).
 *   7. Otherwise ask Claude Haiku to answer using only those chunks.
 *   8. Record the cost of the call against the monthly budget.
 */
import { answerQuestion } from './rag.js';
import { reindexSite } from './indexer.js';
import { hashIp, num } from './util.js';

export { UsageGuard } from './guard.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    // Browsers send an OPTIONS "preflight" before a cross-site POST.
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    }

    try {
      if (url.pathname === '/health') return json({ ok: true }, 200, cors);

      if (url.pathname === '/chat' && request.method === 'POST') {
        // Only pages on the allowed sites may call /chat from a browser.
        if (!cors) return json({ error: 'Origin not allowed.' }, 403);
        return await handleChat(request, env, cors);
      }

      if (url.pathname.startsWith('/admin/')) {
        if (!isAdmin(request, env)) return json({ error: 'Unauthorized.' }, 401);
        if (url.pathname === '/admin/reindex' && request.method === 'POST') {
          return json(await reindexSite(env), 200);
        }
        if (url.pathname === '/admin/usage' && request.method === 'GET') {
          return json(await guard(env).usage(), 200);
        }
      }

      return json({ error: 'Not found.' }, 404, cors);
    } catch (err) {
      console.error('Unhandled error', err);
      return json({ error: 'Something went wrong. Please try again later.' }, 500, cors);
    }
  },

  // Weekly cron: keep the index in step with the live site.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(reindexSite(env).then((r) => console.log('Re-index done', r)));
  },
};

async function handleChat(request, env, cors) {
  // --- 0. Kill switch -------------------------------------------------------
  if (env.CHAT_ENABLED !== 'true') {
    return json({ error: 'The chat is switched off right now.' }, 503, cors);
  }

  // --- 2. Validate input ----------------------------------------------------
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request.' }, 400, cors);
  }
  const question = typeof body.message === 'string' ? body.message.trim() : '';
  const maxChars = num(env.MAX_QUESTION_CHARS, 300);
  if (!question) return json({ error: 'Please type a question.' }, 400, cors);
  if (question.length > maxChars) {
    return json({ error: `Please keep questions under ${maxChars} characters.` }, 400, cors);
  }
  const history = cleanHistory(body.history, num(env.MAX_HISTORY_MESSAGES, 4), maxChars);

  // --- 3. Cost guardrails ---------------------------------------------------
  const ipKey = await hashIp(request.headers.get('CF-Connecting-IP') || 'unknown');

  // 3a. Burst limit: a few questions per minute per visitor.
  const burst = await env.BURST_LIMITER.limit({ key: ipKey });
  if (!burst.success) {
    return json({ error: 'You are asking quickly. Please wait a minute and try again.' }, 429, cors);
  }

  // 3b. Daily caps and monthly budget, counted exactly in the Durable Object.
  //     A question is counted here, before any paid call is made.
  const allowed = await guard(env).reserve(ipKey, {
    perIpDaily: num(env.PER_IP_DAILY_LIMIT, 20),
    globalDaily: num(env.GLOBAL_DAILY_LIMIT, 1000),
    dailyBudgetUsd: num(env.DAILY_BUDGET_USD, 1),
    monthlyBudgetUsd: num(env.MONTHLY_BUDGET_USD, 30),
  });
  if (!allowed.ok) return json({ error: allowed.message }, 429, cors);

  // --- 4 to 7. Retrieve and answer ------------------------------------------
  const result = await answerQuestion(env, question, history);

  // --- 8. Record what the Claude call cost -----------------------------------
  if (result.usage) {
    const usd =
      (result.usage.input_tokens * num(env.PRICE_INPUT_PER_MTOK, 0.1) +
        result.usage.output_tokens * num(env.PRICE_OUTPUT_PER_MTOK, 0.5)) /
      1_000_000;
    await guard(env).recordSpend(usd);
  }

  return json({ answer: result.answer, sources: result.sources }, 200, cors);
}

/** Keep only well-formed recent turns, each trimmed, so the prompt stays small. */
function cleanHistory(history, maxMessages, maxChars) {
  if (!Array.isArray(history)) return [];
  const turns = history
    .filter(
      (m) =>
        m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim(),
    )
    .slice(-maxMessages)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, maxChars * 3) }));
  // The Messages API wants the conversation to start with a user turn.
  while (turns.length && turns[0].role !== 'user') turns.shift();
  return turns;
}

/** The single Durable Object instance that holds all counters. */
function guard(env) {
  return env.USAGE_GUARD.get(env.USAGE_GUARD.idFromName('global'));
}

/** CORS headers if the Origin is on the allow-list, otherwise null. */
function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  if (!origin || !allowed.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function isAdmin(request, env) {
  const auth = request.headers.get('Authorization') || '';
  return Boolean(env.ADMIN_TOKEN) && auth === `Bearer ${env.ADMIN_TOKEN}`;
}

function json(data, status = 200, extraHeaders = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
  });
}
