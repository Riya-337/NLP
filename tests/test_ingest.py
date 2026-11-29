"""Document upload: which files are read as what, and which are refused instead of being turned into garbage text."""
import io

import pytest

from src.serve import ingest


def test_plain_text_and_markdown_are_read_and_normalised():
    text, info = ingest.extract("terms.txt", "Clause 1.\r\nWe may change these terms.\r\n\r\n\r\n\r\n\r\nClause 2.".encode())
    assert info["kind"] == "text" and "\r" not in text and "\n\n\n\n" not in text and text.startswith("Clause 1.")
    assert ingest.extract("notes.md", b"# Heading\nBody text")[1]["kind"] == "text"
    assert ingest.extract("terms", b"No extension at all")[1]["kind"] == "text"


def test_utf8_bom_and_utf16_text_are_decoded():
    assert ingest.extract("a.txt", "﻿Hello नमस्ते".encode("utf-8"))[0].startswith("Hello")
    assert ingest.extract("b.txt", "Hello world".encode("utf-16"))[0] == "Hello world"  # NULs here are normal: it carries a byte-order mark


@pytest.mark.parametrize("name", ["setup.exe", "photo.png", "data.bin", "archive.zip", "sheet.xlsx"])
def test_unsupported_types_are_refused_with_a_clear_message(name):
    with pytest.raises(ValueError, match="unsupported file type"):
        ingest.extract(name, b"MZ\x90\x00\x03")


def test_binary_content_behind_a_text_name_is_refused():
    with pytest.raises(ValueError, match="binary"):
        ingest.extract("terms.txt", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")


def test_docx_text_and_tables_are_read():
    docx = pytest.importorskip("docx")
    d = docx.Document()
    d.add_paragraph("The Company may terminate this agreement at any time.")
    t = d.add_table(rows=1, cols=2)
    t.rows[0].cells[0].text, t.rows[0].cells[1].text = "Fee", "Rs. 500"
    buf = io.BytesIO()
    d.save(buf)
    text, info = ingest.extract("contract.DOCX", buf.getvalue())
    assert info["kind"] == "docx" and "may terminate" in text and "Fee | Rs. 500" in text


def test_pdf_text_is_read_and_a_scan_is_flagged():
    fitz = pytest.importorskip("fitz")
    doc = fitz.open()
    doc.new_page().insert_text((72, 72), "Liability shall not exceed Rs. 1,000 in any event under this agreement.")
    text, info = ingest.extract("c.pdf", doc.tobytes())
    assert info["kind"] == "pdf" and info["pages"] == 1 and "Rs. 1,000" in text and "warning" not in info
    blank = fitz.open()
    blank.new_page()
    assert "scanned" in ingest.extract("scan.pdf", blank.tobytes())[1]["warning"]


def test_very_long_documents_are_truncated_with_a_warning(monkeypatch):
    monkeypatch.setattr(ingest, "MAX_CHARS", 100)
    text, info = ingest.extract("long.txt", ("word " * 100).encode())
    assert len(text) <= 100 and "truncated" in info["warning"]


def test_api_extract_reports_refusals_as_400_and_unknown_api_routes_as_404(tmp_path):
    from fastapi.testclient import TestClient

    from src.serve import app as appmod

    c = TestClient(appmod.app)
    r = c.post("/api/extract", files={"file": ("setup.exe", b"MZ\x90\x00", "application/octet-stream")})
    assert r.status_code == 400 and "unsupported file type" in r.json()["detail"]
    ok = c.post("/api/extract", files={"file": ("t.txt", b"The provider may change these terms.", "text/plain")})
    assert ok.status_code == 200 and "provider may change" in ok.json()["text"]
    # a mistyped API call must not come back as the web page with status 200
    for p in ("/api/nope", "/api/results/..%2Fapp", "/api"):
        assert c.get(p).status_code == 404, p
    assert c.get("/some/page").status_code == 404  # the API server has no pages of its own...
    home = c.get("/")  # ...except a signpost to the app (the app on :8080)
    assert home.status_code == 200 and "8080" in home.text and "cd frontend" in home.text and "/docs" in home.text
