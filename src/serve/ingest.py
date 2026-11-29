"""Document ingestion. The server returns the NORMALISED text and every offset it ever reports is
into that string - the UI re-verifies `text.slice(start, end) === quote` in the browser.

Normalisation is deliberately minimal and applied exactly once: BOM removed, CRLF/CR -> LF,
NBSP/zero-width characters replaced by (or deleted as) plain whitespace of equal visible effect.
"""
from __future__ import annotations

import io
import re

MAX_CHARS = 600_000
TEXT_EXTENSIONS = (".txt", ".md", ".markdown", ".text", "")  # "" = no extension (pasted-in names such as "terms")
_ZW = dict.fromkeys(map(ord, "​‌‍⁠﻿"), None)


def normalise(text: str) -> str:
    text = text.translate(_ZW).replace(" ", " ").replace(" ", "\n").replace(" ", "\n\n")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+\n", "\n", text)  # trailing spaces
    text = re.sub(r"\n{4,}", "\n\n\n", text)
    return text.strip("\n")


def extract(filename: str, data: bytes) -> tuple[str, dict]:
    """-> (text, info). Supports .txt/.md, .pdf (PyMuPDF), .docx (python-docx)."""
    name = (filename or "").lower()
    info: dict = {"filename": filename, "bytes": len(data)}
    if name.endswith(".pdf"):
        import fitz

        doc = fitz.open(stream=data, filetype="pdf")
        pages = [p.get_text("text") for p in doc]
        info.update(kind="pdf", pages=len(pages))
        text = "\n\n".join(pages)
        if len(text.strip()) < 40:
            info["warning"] = "No text layer found - this looks like a scanned PDF. OCR is not included."
    elif name.endswith(".docx"):
        import docx

        d = docx.Document(io.BytesIO(data))
        text = "\n\n".join(p.text for p in d.paragraphs if p.text.strip())
        for t in d.tables:
            for row in t.rows:
                text += "\n" + " | ".join(c.text.strip() for c in row.cells)
        info.update(kind="docx")
    else:
        ext = name[name.rfind("."):] if "." in name.rsplit("/", 1)[-1] else ""
        if ext not in TEXT_EXTENSIONS:
            raise ValueError(f"unsupported file type '{ext}': use .txt, .md, .pdf or .docx")
        if b"\x00" in data[:4096] and not data.startswith((b"\xff\xfe", b"\xfe\xff")):  # NULs without a UTF-16 mark: a binary file, not text
            raise ValueError("this looks like a binary file, not text")
        for enc in ("utf-8-sig", "utf-16", "cp1252", "latin-1"):
            try:
                text = data.decode(enc)
                break
            except UnicodeError:
                continue
        info.update(kind="text")
    text = normalise(text)
    if len(text) > MAX_CHARS:
        info["warning"] = f"Document truncated to the first {MAX_CHARS:,} characters."
        text = text[:MAX_CHARS]
    info["chars"] = len(text)
    return text, info
