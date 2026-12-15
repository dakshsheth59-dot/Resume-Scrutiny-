"""
Resume Scrutiny report microservice — Phase 6 Excel + PDF generators.
"""

from __future__ import annotations

import os
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import Response

from .excel_generator import build_excel
from .pdf_generator import build_pdf

app = FastAPI(
    title="Resume Scrutiny Report Service",
    version="0.6.0",
    description="Phase 6 — 12-sheet Excel and 17-section PDF generation.",
)

EXCEL_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
PDF_MIME = "application/pdf"


def _require_token(authorization: str | None) -> None:
    expected = os.environ.get("REPORT_SERVICE_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=503, detail="REPORT_SERVICE_TOKEN not configured")
    if authorization != f"Bearer {expected}":
        raise HTTPException(status_code=401, detail="Unauthorized")


def _safe_filename(stem: str, ext: str) -> str:
    cleaned = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in stem).strip("-")
    return f"{cleaned or 'assessment'}.{ext}"


@app.get("/health")
def health() -> dict[str, object]:
    return {"ok": True, "service": "report-service", "phase": 6}


@app.post("/v1/excel")
def generate_excel(
    payload: dict[str, Any] | None = None,
    authorization: str | None = Header(default=None),
) -> Response:
    _require_token(authorization)
    body = payload or {}
    try:
        data = build_excel(body)
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=500, detail=f"Excel generation failed: {exc}") from exc
    assessment_id = str(body.get("assessment_id") or "assessment")
    filename = _safe_filename(f"assessment-{assessment_id}", "xlsx")
    return Response(
        content=data,
        media_type=EXCEL_MIME,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/v1/pdf")
def generate_pdf(
    payload: dict[str, Any] | None = None,
    authorization: str | None = Header(default=None),
) -> Response:
    _require_token(authorization)
    body = payload or {}
    try:
        data = build_pdf(body)
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {exc}") from exc
    assessment_id = str(body.get("assessment_id") or "assessment")
    filename = _safe_filename(f"assessment-{assessment_id}", "pdf")
    return Response(
        content=data,
        media_type=PDF_MIME,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
