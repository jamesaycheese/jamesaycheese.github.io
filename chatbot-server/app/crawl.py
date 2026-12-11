"""Crawl the website and turn each page into clean text.

Starts at the home page and follows links that stay on the same site, so new
pages are found automatically as long as some page links to them.
"""
import re
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse, urlunparse

import httpx
from bs4 import BeautifulSoup

# Parts of a page that are not content.
SKIP_TAGS = ["script", "style", "noscript", "svg", "template", "nav", "header", "footer", "canvas", "button", "form"]
BLOCK_TAGS = ["p", "li", "dt", "dd", "td", "th", "figcaption", "blockquote", "section", "article", "div", "br"]


@dataclass
class Page:
    url: str
    title: str
    text: str
    description: str = ""


def crawl(site_url: str, max_pages: int = 60, client: httpx.Client | None = None) -> list[Page]:
    """Breadth-first crawl from site_url. Returns pages with readable text."""
    own_client = client is None
    client = client or httpx.Client(timeout=20, follow_redirects=True, headers={"User-Agent": "site-chatbot-indexer"})
    start = _normalise(site_url, site_url)
    queue, seen, pages = [start], {start}, []
    try:
        while queue and len(pages) < max_pages:
            url = queue.pop(0)
            try:
                res = client.get(url)
            except httpx.HTTPError as err:
                print(f"skip {url}: {err}")
                continue
            if res.status_code != 200 or "text/html" not in res.headers.get("content-type", ""):
                continue
            page, links = extract_page(res.text, url)
            if len(page.text) > 50:
                pages.append(page)
            for link in links:
                if link not in seen and len(seen) < max_pages * 3:
                    seen.add(link)
                    queue.append(link)
    finally:
        if own_client:
            client.close()
    return pages


def extract_page(html: str, url: str) -> tuple[Page, list[str]]:
    """Return the page's title, readable text and same-site links.

    Headings become "## Heading" lines so the chunker can split on them.
    """
    soup = BeautifulSoup(html, "html.parser")

    title = (soup.title.get_text(" ", strip=True) if soup.title else "") or url
    title = title.split("|")[0].strip()  # "About | James Kwok" -> "About"
    meta = soup.find("meta", attrs={"name": "description"})
    description = meta.get("content", "").strip() if meta else ""

    links = []
    for a in soup.find_all("a", href=True):
        link = _normalise(a["href"], url)
        if link:
            links.append(link)

    for tag in soup.find_all(SKIP_TAGS):
        tag.decompose()
    for h in soup.find_all(["h1", "h2", "h3", "h4"]):
        h.insert_before("\n\n## ")
        h.insert_after("\n")
    for tag in soup.find_all(BLOCK_TAGS):
        tag.insert_before("\n")

    body = soup.body or soup
    # separator=" " keeps words in neighbouring inline tags apart.
    text = body.get_text(" ")
    # Tidy: one space between words, no empty lines.
    lines = (re.sub(r"\s+", " ", line).strip() for line in text.split("\n"))
    text = "\n".join(line for line in lines if line)
    return Page(url=url, title=title, text=text, description=description), links


def _normalise(href: str, base: str) -> str | None:
    """Same-site HTML pages only, without #hash or ?query."""
    try:
        u = urlparse(urljoin(base, href))
    except ValueError:
        return None
    if u.scheme not in ("http", "https") or u.netloc != urlparse(base).netloc:
        return None
    path = u.path or "/"
    if path.endswith("/index.html"):
        path = path[: -len("index.html")]
    last = path.rsplit("/", 1)[-1]
    if "." in last and not last.endswith(".html"):
        return None  # images, PDFs, scripts...
    return urlunparse((u.scheme, u.netloc, path, "", "", ""))
