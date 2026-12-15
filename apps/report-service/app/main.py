"""
Phase 1 scaffold for the report microservice.
Excel (12 sheets + 5 charts) and PDF (17 sections) land in Phase 6.
"""

from __future__ import annotations

import os

from fastapi import FastAPI, Header, HTTPException

app = FastAPI(
    title="Resume Scrutiny Report Service",
    version="0.1.0",
    description="Phase 1 scaffold — generators arrive in Phase 6.",
)


def _require_token(authorization: str | None) -> None:
    expected = os.environ.get("REPORT_SERVICE_TOKEN", "")
    if not expected:
        # Local scaffold without secrets still rejects unauthenticated callers.
        raise HTTPException(status_code=503, detail="REPORT_SERVICE_TOKEN not configured")
    if authorization != f"Bearer {expected}":
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/health")
def health() -> dict[str, object]:
    return {"ok": True, "service": "report-service", "phase": 1}


@app.post("/v1/excel")
def generate_excel(authorization: str | None = Header(default=None)) -> dict[str, str]:
    _require_token(authorization)
    raise HTTPException(status_code=501, detail="Excel generation lands in Phase 6")


@app.post("/v1/pdf")
def generate_pdf(authorization: str | None = Header(default=None)) -> dict[str, str]:
    _require_token(authorization)
    raise HTTPException(status_code=501, detail="PDF generation lands in Phase 6")
