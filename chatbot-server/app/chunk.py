"""Split a page's text into chunks for embedding.

Why chunk at all? An embedding is ONE vector for a whole piece of text.
One vector for a whole page blurs many topics together; one vector per
section matches a specific question much better. Small chunks also mean only
the relevant text goes into the prompt, so the small local model stays fast.

Strategy
  - Split into sections at "## Heading" lines (the crawler writes those).
  - Pack a section's paragraphs into chunks of up to max_chars.
  - Start every chunk with its section heading, so it reads on its own.
  - Repeat the last paragraph of a chunk at the start of the next one
    (overlap), so a sentence near a boundary is not lost.
"""
import re


def chunk_text(text: str, max_chars: int = 900) -> list[str]:
    sections: list[tuple[str, list[str]]] = []
    heading, paras = "", []

    for raw in text.split("\n"):
        line = re.sub(r"\s+", " ", raw).strip()
        if not line:
            continue
        if line.startswith("## "):
            if paras or heading:
                sections.append((heading, paras))
            heading, paras = line[3:].strip(), []
        else:
            paras.append(line)
    sections.append((heading, paras))

    chunks: list[str] = []
    for heading, paras in sections:
        if not paras:
            continue
        prefix = f"{heading}\n" if heading else ""
        room = max_chars - len(prefix)
        buf: list[str] = []
        size = 0
        for para in paras:
            for piece in _split_long(para, room):
                if buf and size + len(piece) > room:
                    chunks.append(prefix + "\n".join(buf))
                    last = buf[-1]
                    buf = [last] if len(last) < max_chars / 3 else []
                    size = sum(len(p) + 1 for p in buf)
                buf.append(piece)
                size += len(piece) + 1
        if buf:
            chunks.append(prefix + "\n".join(buf))

    # Drop tiny fragments (stray labels) that mean nothing on their own.
    return [c for c in chunks if len(c) >= 40]


def _split_long(para: str, limit: int) -> list[str]:
    """Cut a paragraph longer than `limit` at sentence ends."""
    if len(para) <= limit:
        return [para]
    out, buf = [], ""
    for sentence in re.split(r"(?<=[.!?])\s+", para):
        if buf and len(buf) + len(sentence) + 1 > limit:
            out.append(buf)
            buf = ""
        buf = f"{buf} {sentence}" if buf else sentence
        while len(buf) > limit:
            out.append(buf[:limit])
            buf = buf[limit:]
    if buf:
        out.append(buf)
    return out
