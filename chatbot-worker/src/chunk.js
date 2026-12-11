/**
 * Split a page's text into chunks for embedding.
 *
 * Why chunk at all? An embedding is one vector for a whole piece of text.
 * A vector for a whole page blurs many topics together; a vector for one
 * section matches a specific question much better. Small chunks also mean
 * only the relevant text is sent to Claude, which keeps each call cheap.
 *
 * Strategy
 *   - Split into sections at "## Heading" lines.
 *   - Pack paragraphs of a section into chunks of up to maxChars.
 *   - Start every chunk with its section heading, so it reads on its own.
 *   - Repeat the last paragraph of a chunk at the start of the next (overlap),
 *     so a sentence that spans a boundary is not lost.
 */
export function chunkText(text, maxChars = 900) {
  const sections = [];
  let current = { heading: '', paras: [] };

  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      if (current.paras.length || current.heading) sections.push(current);
      current = { heading: line.slice(3).trim(), paras: [] };
    } else {
      current.paras.push(line);
    }
  }
  sections.push(current);

  const chunks = [];
  for (const { heading, paras } of sections) {
    if (!paras.length) continue;
    const prefix = heading ? `${heading}\n` : '';
    let buf = [];
    let len = 0;

    for (let para of paras) {
      // A single paragraph longer than maxChars is cut at sentence ends.
      for (const piece of splitLong(para, maxChars - prefix.length)) {
        if (len + piece.length > maxChars - prefix.length && buf.length) {
          chunks.push(prefix + buf.join('\n'));
          const overlap = buf[buf.length - 1];
          buf = overlap.length < maxChars / 3 ? [overlap] : [];
          len = buf.reduce((n, p) => n + p.length + 1, 0);
        }
        buf.push(piece);
        len += piece.length + 1;
      }
    }
    if (buf.length) chunks.push(prefix + buf.join('\n'));
  }

  // Drop tiny fragments (stray labels) that carry no meaning on their own.
  return chunks.filter((c) => c.length >= 40);
}

function splitLong(para, max) {
  if (para.length <= max) return [para];
  const out = [];
  let buf = '';
  for (const sentence of para.split(/(?<=[.!?])\s+/)) {
    if (buf && buf.length + sentence.length + 1 > max) {
      out.push(buf);
      buf = '';
    }
    buf = buf ? `${buf} ${sentence}` : sentence;
    while (buf.length > max) {
      out.push(buf.slice(0, max));
      buf = buf.slice(max);
    }
  }
  if (buf) out.push(buf);
  return out;
}
