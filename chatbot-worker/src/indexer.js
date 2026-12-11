/**
 * Indexing: crawl the website, split each page into chunks, embed each chunk,
 * and store the vectors in Vectorize. Runs on POST /admin/reindex and weekly.
 *
 *   page HTML --(extractPage)--> clean text with headings
 *             --(chunkText)----> ~900-character pieces
 *             --(embed)--------> one 768-number vector per piece
 *             --(upsert)-------> Vectorize, with the text kept as metadata
 */
import { embed } from './rag.js';
import { chunkText } from './chunk.js';
import { num, shortHash } from './util.js';

// Elements whose text is not page content.
const SKIP = 'script, style, noscript, svg, template, nav, header, footer, canvas, button, form';
// Elements that should start a new line in the extracted text.
const BLOCKS = 'p, li, dt, dd, td, th, figcaption, blockquote, section, article, div, br';

export async function reindexSite(env) {
  const pages = await crawl(env.SITE_URL, num(env.MAX_PAGES, 25));

  // Build all chunks first.
  const records = [];
  for (const page of pages) {
    const pageId = await shortHash(page.url);
    chunkText(page.text).forEach((text, i) => {
      records.push({
        id: `${pageId}-${i}`,
        // The page title is put in front so each chunk makes sense on its own.
        embedText: `${page.title}\n${text}`,
        metadata: { url: page.url, title: page.title, text },
      });
    });
  }

  // Embed and upsert in batches of 50 (Workers AI accepts up to 100 texts per call).
  for (let i = 0; i < records.length; i += 50) {
    const batch = records.slice(i, i + 50);
    const vectors = await embed(env, batch.map((r) => r.embedText));
    await env.VECTORIZE.upsert(batch.map((r, j) => ({ id: r.id, values: vectors[j], metadata: r.metadata })));
  }

  // Delete vectors from the last run that no longer exist (removed pages,
  // or pages that got shorter), so old text is never retrieved.
  const guard = env.USAGE_GUARD.get(env.USAGE_GUARD.idFromName('global'));
  const newIds = records.map((r) => r.id);
  const stale = (await guard.getIndexedIds()).filter((id) => !newIds.includes(id));
  for (let i = 0; i < stale.length; i += 100) await env.VECTORIZE.deleteByIds(stale.slice(i, i + 100));
  await guard.setIndexedIds(newIds);

  return { pages: pages.map((p) => p.url), chunks: records.length, deleted: stale.length };
}

/**
 * Breadth-first crawl starting at the home page, following links that stay
 * on the same site and look like HTML pages. Stops at maxPages.
 */
export async function crawl(siteUrl, maxPages) {
  const start = new URL(siteUrl);
  const queue = [start.href];
  const seen = new Set(queue);
  const pages = [];

  while (queue.length && pages.length < maxPages) {
    const url = queue.shift();
    const res = await fetch(url, { headers: { 'User-Agent': 'site-chatbot-indexer' } });
    if (!res.ok || !(res.headers.get('Content-Type') || '').includes('text/html')) continue;

    const page = await extractPage(res, url);
    if (page.text.length > 50) pages.push(page);

    for (const link of page.links) {
      if (!seen.has(link) && pages.length + queue.length < maxPages) {
        seen.add(link);
        queue.push(link);
      }
    }
  }
  return pages;
}

/** Normalise a link: same host only, HTML-looking, no #hash or ?query. */
function normaliseLink(href, base) {
  try {
    const u = new URL(href, base);
    if (u.host !== new URL(base).host || !/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    u.search = '';
    if (u.pathname.endsWith('/index.html')) u.pathname = u.pathname.slice(0, -'index.html'.length);
    const last = u.pathname.split('/').pop();
    if (last && last.includes('.') && !last.endsWith('.html')) return null; // images, PDFs, JS...
    return u.href;
  } catch {
    return null;
  }
}

/**
 * Pull the title, readable text and links out of one page using
 * HTMLRewriter (Cloudflare's streaming HTML parser).
 * Headings become "## Heading" lines so the chunker can split on them.
 */
async function extractPage(response, url) {
  let title = '';
  let text = '';
  let skipDepth = 0; // > 0 while inside <nav>, <script>, etc.
  let inTitle = false;
  const links = new Set();

  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        inTitle = true;
        el.onEndTag(() => (inTitle = false));
      },
    })
    .on(SKIP, {
      element(el) {
        skipDepth++;
        el.onEndTag(() => skipDepth--);
      },
    })
    .on('*', {
      // Inline tags like <span> often sit between words with no space, which
      // would glue words together ("ProjectsSix"). A space here fixes that.
      element() {
        if (!skipDepth) text += ' ';
      },
    })
    .on('h1, h2, h3, h4', {
      element() {
        if (!skipDepth) text += '\n\n## ';
      },
    })
    .on(BLOCKS, {
      element() {
        if (!skipDepth) text += '\n';
      },
    })
    .on('a[href]', {
      element(el) {
        const link = normaliseLink(el.getAttribute('href'), url);
        if (link) links.add(link);
      },
    })
    .onDocument({
      text(chunk) {
        if (inTitle) title += chunk.text;
        else if (!skipDepth) text += chunk.text;
      },
    });

  await rewriter.transform(response).arrayBuffer(); // run the parser to the end

  title = decodeEntities(title).replace(/\s+/g, ' ').trim().replace(/\s*\|.*$/, '') || url;
  return { url, title, text: decodeEntities(text), links: [...links] };
}

/** HTMLRewriter gives raw text, so turn the common HTML entities back into characters. */
function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&copy;/g, '©')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
