/** Small helpers shared by the other files. */

/** Read a numeric setting from wrangler.jsonc "vars" (they arrive as strings). */
export function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Hash the visitor's IP so raw IPs are never stored.
 * The hash is only used as a counter key.
 */
export async function hashIp(ip) {
  const bytes = new TextEncoder().encode(`site-chatbot:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Short, stable id for a URL, used in vector ids (Vectorize ids max 64 bytes). */
export async function shortHash(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
