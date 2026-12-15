#!/usr/bin/env python3
"""Generate sample Excel/PDF artifacts without starting a server."""

from __future__ import annotations

import html
import io
import re
import sys
import zipfile
from pathlib import Path
from xml.sax.saxutils import unescape

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.excel_generator import SHEET_NAMES, build_excel
from app.pdf_generator import SECTION_TITLES, build_pdf, build_pdf_html
from app.sample_payload import sample_payload

OUT_XLSX = Path("/tmp/phase6-sample.xlsx")
OUT_PDF = Path("/tmp/phase6-sample.pdf")


def _sheet_names(xlsx_bytes: bytes) -> tuple[list[str], list[str]]:
    with zipfile.ZipFile(io.BytesIO(xlsx_bytes)) as zf:
        workbook_xml = zf.read("xl/workbook.xml").decode("utf-8")
        charts = [
            n
            for n in zf.namelist()
            if n.startswith("xl/charts/chart") and n.endswith(".xml")
        ]
    names = [
        unescape(html.unescape(n))
        for n in re.findall(r'<sheet[^>]*name="([^"]+)"', workbook_xml)
    ]
    return names, charts


def main() -> int:
    payload = sample_payload()
    xlsx = build_excel(payload)
    html_doc = build_pdf_html(payload)
    pdf = build_pdf(payload)

    OUT_XLSX.write_bytes(xlsx)
    OUT_PDF.write_bytes(pdf)

    names, charts = _sheet_names(xlsx)
    missing_sheets = [name for name in SHEET_NAMES if name not in names]

    missing_html = [
        f"section-{i:02d}"
        for i in range(1, 18)
        if f'id="section-{i:02d}"' not in html_doc
    ]

    reader = PdfReader(io.BytesIO(pdf))
    pdf_text = "\n".join((page.extract_text() or "") for page in reader.pages)
    missing_pdf = []
    for i, title in enumerate(SECTION_TITLES, start=1):
        prefix = title.split("(")[0].strip()
        if prefix not in pdf_text and title not in pdf_text:
            missing_pdf.append(title)

    print(f"xlsx: {OUT_XLSX} ({len(xlsx)} bytes)")
    print(f"pdf:  {OUT_PDF} ({len(pdf)} bytes)")
    print(f"sheets({len(names)}): {names}")
    print(f"charts: {len(charts)}")
    print(
        f"pdf_sections: html={17 - len(missing_html)}/17 "
        f"text={17 - len(missing_pdf)}/17"
    )

    if missing_sheets or missing_html or missing_pdf or len(charts) < 5:
        print(f"missing_sheets={missing_sheets or 'none'}")
        print(f"missing_html={missing_html or 'none'}")
        print(f"missing_pdf={missing_pdf or 'none'}")
        print("FAIL")
        return 1

    print("PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
