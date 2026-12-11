"""Run the text extractor on the real pages of this website."""
from pathlib import Path

from app.crawl import _normalise, extract_page

SITE = Path(__file__).resolve().parents[2]


def test_extracts_about_page():
    page, links = extract_page((SITE / "about.html").read_text(), "https://jamesquantai.com/about.html")
    assert page.title == "About"
    assert "Northwestern University" in page.text
    assert "## About" in page.text
    # words from neighbouring tags are not glued together
    assert "Intelligence Northwestern" in page.text
    assert "https://jamesquantai.com/projects.html" in links
    assert not any("github.com" in l for l in links)  # other sites are not followed


def test_skips_scripts_and_nav():
    html = "<html><head><title>T | X</title><script>var secret=1</script></head><body><nav>Menu</nav><p>Hello there visitor</p></body></html>"
    page, _ = extract_page(html, "https://a.test/")
    assert "secret" not in page.text and "Menu" not in page.text
    assert "Hello there visitor" in page.text
    assert page.title == "T"


def test_normalise_links():
    base = "https://jamesquantai.com/projects/x.html"
    assert _normalise("../index.html", base) == "https://jamesquantai.com/"
    assert _normalise("/form-check/#top", base) == "https://jamesquantai.com/form-check/"
    assert _normalise("/assets/a.png", base) is None
    assert _normalise("https://github.com/x", base) is None
