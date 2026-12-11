"""End-to-end test of the server with a fake Ollama and a fake website."""
import json

import pytest
from fastapi.testclient import TestClient

from conftest import fake_vector

PAGES = {
    "https://site.test/": '<html><head><title>Home | J</title></head><body><a href="/books.html">Books</a><h1>Home</h1><p>James builds machine learning projects such as a Kaggle LLM detector and a fraud model.</p></body></html>',
    "https://site.test/books.html": "<html><head><title>Books | J</title></head><body><h1>Books</h1><p>Kai the AI Boy is a book series that teaches kids how AI learns.</p></body></html>",
}


class FakeResponse:
    def __init__(self, url):
        self.status_code = 200 if url in PAGES else 404
        self.text = PAGES.get(url, "")
        self.headers = {"content-type": "text/html"}


@pytest.fixture(scope="module")
def client():
    from app import crawl, main, ollama, store

    crawl.httpx.Client.get = lambda self, url: FakeResponse(url)
    ollama._embed = lambda texts: [fake_vector(t) for t in texts]

    async def fake_chat(messages):
        assert "<site_content>" in messages[-1]["content"]
        for word in ["Kai ", "the ", "AI ", "Boy ", "teaches ", "kids."]:
            yield word

    ollama.chat_stream = fake_chat
    store.reindex()
    with TestClient(main.app) as c:
        yield c


def ask(client, message, ip="1.1.1.1", origin="https://site.test"):
    return client.post("/chat", json={"message": message}, headers={"Origin": origin, "CF-Connecting-IP": ip})


def lines(res):
    return [json.loads(l) for l in res.text.splitlines() if l]


def test_health_shows_index(client):
    assert client.get("/health").json()["chunks"] >= 3  # 2 pages + site overview


def test_site_overview_lists_every_page():
    from app import store
    from app.crawl import Page

    text = store.site_overview([Page("https://a.test/", "Home", "Hi", "Projects and books"), Page("https://a.test/b.html", "Books", "x")])
    assert "- Home: Projects and books (https://a.test/)" in text
    assert "- Books: x (https://a.test/b.html)" in text


def test_on_topic_question_streams_answer_with_sources(client):
    out = lines(ask(client, "Tell me about the Kai books for kids", ip="2.2.2.2"))
    assert out[0]["type"] == "sources"
    assert out[0]["sources"][0]["url"] == "https://site.test/books.html"
    assert "".join(o["text"] for o in out if o["type"] == "token") == "Kai the AI Boy teaches kids."
    assert out[-1]["type"] == "done"


def test_off_topic_question_is_refused_without_the_model(client):
    out = lines(ask(client, "What is the weather for pizza?", ip="3.3.3.3"))
    assert "only answer questions" in out[0]["text"]


def test_wrong_origin_blocked(client):
    assert ask(client, "hi", origin="https://evil.test").status_code == 403


def test_question_length_limit(client):
    assert ask(client, "a" * 301, ip="4.4.4.4").status_code == 400


def test_daily_limit_per_visitor(client):
    codes = [ask(client, "projects?", ip="5.5.5.5").status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


def test_admin_needs_token(client):
    assert client.get("/admin/usage").status_code == 401
    usage = client.get("/admin/usage", headers={"Authorization": "Bearer secret"}).json()
    assert usage["questions_today"] >= 1 and usage["chunks"] >= 2
