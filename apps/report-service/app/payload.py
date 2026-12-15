"""Tolerant assessment payload helpers — never crash on missing sections."""

from __future__ import annotations

from typing import Any


INSUFFICIENT = "Insufficient evidence"
NA = "N/A"

SCORE_CATEGORY_LABELS: dict[str, str] = {
    "resume_structure_readability": "Resume Structure & Readability",
    "ats_compatibility": "ATS Compatibility",
    "professional_experience": "Professional Experience",
    "achievement_quality": "Achievement Quality",
    "skills_qualifications": "Skills & Qualifications",
    "target_role_alignment": "Target Role Alignment",
    "career_progression_clarity": "Career Progression Clarity",
}

DEFAULT_CATEGORIES = list(SCORE_CATEGORY_LABELS.keys())

RECRUITER_QUESTIONS: list[tuple[str, str]] = [
    ("professional_positioning", "Professional positioning"),
    ("strongest_capabilities", "Strongest capabilities"),
    ("employer_value_proposition", "Employer value proposition"),
    ("best_matching_job_roles", "Best matching job roles"),
    ("biggest_professional_weaknesses", "Biggest professional weaknesses"),
    ("recruiter_concerns", "Recruiter concerns"),
    ("adequacy_of_demonstrated_achievements", "Adequacy of demonstrated achievements"),
    ("career_progression_logic", "Career progression logic"),
    ("critical_missing_information", "Critical missing information"),
    ("priority_fixes_before_applying", "Priority fixes before applying"),
]


def as_dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def as_str(value: Any, default: str = NA) -> str:
    if value is None:
        return default
    if isinstance(value, str):
        text = value.strip()
        return text if text else default
    if isinstance(value, (int, float, bool)):
        return str(value)
    return default


def as_number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.strip())
        except ValueError:
            return None
    return None


def score_display(value: Any) -> str:
    if value is None:
        return INSUFFICIENT
    if isinstance(value, str) and value.upper() in {
        "INSUFFICIENT_EVIDENCE",
        INSUFFICIENT.upper(),
    }:
        return INSUFFICIENT
    num = as_number(value)
    if num is None:
        text = as_str(value, INSUFFICIENT)
        return text if text != NA else INSUFFICIENT
    return f"{num:.0f}" if num == int(num) else f"{num:.1f}"


def score_numeric(value: Any, fallback: float = 0.0) -> float:
    if isinstance(value, str) and value.upper() in {
        "INSUFFICIENT_EVIDENCE",
        INSUFFICIENT.upper(),
    }:
        return fallback
    num = as_number(value)
    return float(num) if num is not None else fallback


def evidence_refs(value: Any) -> str:
    """Flatten fact_id / evidence citations into a cell-friendly string."""
    if value is None:
        return NA
    if isinstance(value, str):
        return value or NA
    if isinstance(value, list):
        parts = [evidence_refs(item) for item in value]
        parts = [p for p in parts if p and p != NA]
        return ", ".join(parts) if parts else NA
    if isinstance(value, dict):
        fact_ids = value.get("fact_ids") or value.get("source_fact_ids")
        if fact_ids:
            return evidence_refs(fact_ids)
        for key in ("fact_id", "bullet_fact_id", "employment_fact_id", "target_fact_id"):
            if value.get(key):
                return as_str(value.get(key), NA)
        quote = value.get("quote") or value.get("summary")
        if quote:
            return as_str(quote, NA)[:120]
        return NA
    return as_str(value, NA)


def get_nested(data: dict[str, Any], *keys: str, default: Any = None) -> Any:
    cur: Any = data
    for key in keys:
        if not isinstance(cur, dict):
            return default
        cur = cur.get(key, default)
    return cur


class AssessmentView:
    """Normalized read-model over a loosely typed report payload."""

    def __init__(self, payload: dict[str, Any] | None) -> None:
        self.raw = as_dict(payload)
        self.assessment_id = as_str(self.raw.get("assessment_id"), "unknown")
        self.candidate_name = as_str(self.raw.get("candidate_name"), "Candidate")
        self.generated_at = as_str(self.raw.get("generated_at"), NA)
        self.target = as_dict(self.raw.get("target"))
        self.resume = as_dict(self.raw.get("resume"))
        self.scores = as_dict(self.raw.get("scores"))
        self.agents = as_dict(self.raw.get("agents"))

    def agent(self, key: str) -> dict[str, Any]:
        return as_dict(self.agents.get(key))

    @property
    def target_job_title(self) -> str:
        return as_str(self.target.get("target_job_title"), NA)

    @property
    def target_company(self) -> str:
        return as_str(self.target.get("target_company"), NA)

    @property
    def target_industry(self) -> str:
        return as_str(self.target.get("target_industry"), NA)

    @property
    def overall_score(self) -> Any:
        return self.scores.get("overall")

    @property
    def confidence(self) -> str:
        return as_str(self.scores.get("confidence"), INSUFFICIENT)

    @property
    def disclaimer(self) -> str:
        return as_str(
            self.scores.get("disclaimer"),
            "Scores are diagnostic indicators of resume evidence quality and role alignment signals.",
        )

    @property
    def limitations(self) -> list[str]:
        items = as_list(self.scores.get("limitations"))
        return [as_str(item, INSUFFICIENT) for item in items] or [INSUFFICIENT]

    def category_rows(self) -> list[dict[str, Any]]:
        categories = as_list(self.scores.get("categories"))
        by_key: dict[str, dict[str, Any]] = {}
        for item in categories:
            row = as_dict(item)
            key = as_str(row.get("category"), "")
            if key:
                by_key[key] = row

        rows: list[dict[str, Any]] = []
        keys = list(by_key.keys()) if by_key else DEFAULT_CATEGORIES
        # Prefer canonical order when available.
        ordered = [k for k in DEFAULT_CATEGORIES if k in by_key or not by_key]
        if by_key:
            ordered = [k for k in DEFAULT_CATEGORIES if k in by_key] + [
                k for k in keys if k not in DEFAULT_CATEGORIES
            ]
        else:
            ordered = DEFAULT_CATEGORIES

        for key in ordered:
            row = by_key.get(key, {})
            value = row.get("value", INSUFFICIENT if not by_key else row.get("value"))
            if not by_key:
                value = INSUFFICIENT
            rows.append(
                {
                    "category": key,
                    "label": SCORE_CATEGORY_LABELS.get(key, key.replace("_", " ").title()),
                    "value": value,
                    "weight": row.get("weight", NA),
                    "weighted_contribution": row.get("weighted_contribution", NA),
                    "evidence": evidence_refs(
                        row.get("evidence_fact_ids") or row.get("evidence")
                    ),
                    "improvements": as_list(row.get("improvement_opportunities")),
                    "coverage_notes": as_str(row.get("coverage_notes"), NA),
                }
            )
        return rows

    def contact(self) -> dict[str, Any]:
        return as_dict(self.resume.get("contact"))

    def employment(self) -> list[dict[str, Any]]:
        return [as_dict(x) for x in as_list(self.resume.get("employment"))]

    def education(self) -> list[dict[str, Any]]:
        return [as_dict(x) for x in as_list(self.resume.get("education"))]

    def skills(self) -> list[dict[str, Any]]:
        tech = [as_dict(x) for x in as_list(self.resume.get("technical_skills"))]
        soft = [as_dict(x) for x in as_list(self.resume.get("soft_skills"))]
        return tech + soft

    def certifications_resume(self) -> list[dict[str, Any]]:
        return [as_dict(x) for x in as_list(self.resume.get("certifications"))]

    def executive_summary(self) -> str:
        agent8 = self.agent("agent8")
        text = as_str(agent8.get("executive_summary"), "")
        if text and text != NA:
            return text
        overall = score_display(self.overall_score)
        return (
            f"Assessment for {self.candidate_name} targeting {self.target_job_title}. "
            f"Overall diagnostic score: {overall}. Confidence: {self.confidence}."
        )

    def recruiter_qa(self) -> list[dict[str, str]]:
        agent8 = self.agent("agent8")
        answers = {
            as_str(as_dict(item).get("question"), ""): as_dict(item)
            for item in as_list(agent8.get("recruiter_perspective"))
        }
        rows: list[dict[str, str]] = []
        for key, label in RECRUITER_QUESTIONS:
            item = answers.get(key, {})
            rows.append(
                {
                    "question_key": key,
                    "question": label,
                    "answer": as_str(item.get("answer"), INSUFFICIENT),
                    "kind": as_str(item.get("kind"), "objective_finding"),
                    "evidence": evidence_refs(item.get("evidence")),
                }
            )
        return rows
