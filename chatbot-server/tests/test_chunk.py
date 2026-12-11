from app.chunk import chunk_text


def test_splits_on_headings_and_prefixes_heading():
    text = "\n## Projects\nA backtesting project that tests trading signals on 20 years of data.\n## Books\nKai the AI Boy teaches kids aged 5 to 8 how AI learns."
    chunks = chunk_text(text)
    assert len(chunks) == 2
    assert chunks[0].startswith("Projects\n")
    assert chunks[1].startswith("Books\n")


def test_long_sections_respect_size_and_overlap():
    para = "Paragraph {} talks about machine learning models and how they are trained on data."
    text = "## Long\n" + "\n".join(para.format(i) for i in range(40))
    chunks = chunk_text(text, 400)
    assert len(chunks) > 3
    assert all(len(c) <= 400 for c in chunks)
    assert chunks[1].split("\n")[1] == chunks[0].split("\n")[-1]  # overlap


def test_huge_paragraph_is_cut():
    chunks = chunk_text("## Big\n" + "This is one sentence about the site. " * 100, 300)
    assert all(len(c) <= 300 for c in chunks)


def test_tiny_fragments_dropped():
    assert chunk_text("## Nav\nHome") == []
