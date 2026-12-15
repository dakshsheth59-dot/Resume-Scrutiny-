"""Generator tests — 12 sheets, ≥5 charts, 17 PDF section markers."""

from __future__ import annotations

import html
import io
import re
import sys
import zipfile
from pathlib import Path
from xml.sax.saxutils import unescape

import pytest
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.excel_generator import SHEET_NAMES, build_excel  # noqa: E402
from app.pdf_generator import SECTION_TITLES, build_pdf, build_pdf_html  # noqa: E402
from app.sample_payload import sample_payload  # noqa: E402


def _workbook_sheet_names(xlsx_bytes: bytes) -> list[str]:
    with zipfile.ZipFile(io.BytesIO(xlsx_bytes)) as zf:
        workbook_xml = zf.read("xl/workbook.xml").decode("utf-8")
    raw = re.findall(r'<sheet[^>]*name="([^"]+)"', workbook_xml)
    return [unescape(html.unescape(name)) for name in raw]


def _chart_count(xlsx_bytes: bytes) -> int:
    with zipfile.ZipFile(io.BytesIO(xlsx_bytes)) as zf:
        chart_parts = [
            name
            for name in zf.namelist()
            if name.startswith("xl/charts/chart") and name.endswith(".xml")
        ]
    return len(chart_parts)


def test_excel_has_exact_twelve_sheets_and_five_charts() -> None:
    data = build_excel(sample_payload())
    assert data[:2] == b"PK"
    names = _workbook_sheet_names(data)
    assert names == SHEET_NAMES
    assert len(names) == 12
    assert _chart_count(data) >= 5


def test_excel_empty_payload_still_complete() -> None:
    data = build_excel({})
    names = _workbook_sheet_names(data)
    assert names == SHEET_NAMES
    assert _chart_count(data) >= 5


def test_pdf_html_has_seventeen_section_markers() -> None:
    html_doc = build_pdf_html(sample_payload())
    for i in range(1, 18):
        marker = f'id="section-{i:02d}"'
        assert marker in html_doc, f"Missing HTML marker {marker}"
    for title in SECTION_TITLES:
        assert html.escape(title) in html_doc or title in html_doc


def test_pdf_bytes_and_text_layer_sections() -> None:
    pytest.importorskip("weasyprint")
    pdf = build_pdf(sample_payload())
    assert pdf[:4] == b"%PDF"
    reader = PdfReader(io.BytesIO(pdf))
    text = "\n".join((page.extract_text() or "") for page in reader.pages)
    assert len(pdf) > 2000
    for i, title in enumerate(SECTION_TITLES, start=1):
        # Full title or stable prefix must appear in the PDF text layer.
        prefix = title.split("(")[0].strip()
        assert prefix in text or title in text, f"Missing PDF section text for {title}"
        assert f"{i}." in text


def test_pdf_empty_payload_has_placeholders() -> None:
    html_doc = build_pdf_html({})
    assert "Insufficient evidence" in html_doc
    for i in range(1, 18):
        assert f'id="section-{i:02d}"' in html_doc
