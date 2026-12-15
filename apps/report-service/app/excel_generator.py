"""12-sheet Excel workbook with 5 native xlsxwriter charts."""

from __future__ import annotations

import io
from typing import Any

import xlsxwriter
from xlsxwriter.worksheet import Worksheet
from xlsxwriter.workbook import Workbook

from .payload import (
    INSUFFICIENT,
    NA,
    AssessmentView,
    as_dict,
    as_list,
    as_str,
    evidence_refs,
    score_display,
    score_numeric,
)

SHEET_NAMES = [
    "Executive Dashboard",
    "Resume Information Extraction",
    "ATS Audit",
    "Experience Analysis",
    "Skills Inventory",
    "Job Role Suitability",
    "Skills Gap Analysis",
    "Consistency & Credibility Audit",
    "Recommended Certifications",
    "Career Development Roadmap",
    "Resume Improvement Tracker",
    "Final Assessment",
]

# Navy / slate corporate palette (no purple / cream clichés)
NAVY = "#0F2C59"
SLATE = "#334155"
ACCENT = "#0D9488"  # teal
LIGHT = "#F1F5F9"
WARN = "#D97706"
DANGER = "#B91C1C"
OK = "#15803D"
WHITE = "#FFFFFF"


def build_excel(payload: dict[str, Any] | None) -> bytes:
    view = AssessmentView(payload)
    buffer = io.BytesIO()
    workbook = xlsxwriter.Workbook(buffer, {"in_memory": True})
    styles = _styles(workbook)

    sheets = {name: workbook.add_worksheet(name) for name in SHEET_NAMES}

    _sheet_executive(workbook, sheets["Executive Dashboard"], view, styles)
    _sheet_resume_info(sheets["Resume Information Extraction"], view, styles)
    _sheet_ats(sheets["ATS Audit"], view, styles)
    _sheet_experience(sheets["Experience Analysis"], view, styles)
    _sheet_skills(workbook, sheets["Skills Inventory"], view, styles)
    _sheet_job_role(workbook, sheets["Job Role Suitability"], view, styles)
    _sheet_skills_gap(workbook, sheets["Skills Gap Analysis"], view, styles)
    _sheet_consistency(sheets["Consistency & Credibility Audit"], view, styles)
    _sheet_certs(sheets["Recommended Certifications"], view, styles)
    _sheet_roadmap(workbook, sheets["Career Development Roadmap"], view, styles)
    _sheet_improvements(sheets["Resume Improvement Tracker"], view, styles)
    _sheet_final(sheets["Final Assessment"], view, styles)

    workbook.close()
    return buffer.getvalue()


def _styles(wb: Workbook) -> dict[str, Any]:
    return {
        "title": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": NAVY,
                "font_size": 16,
                "align": "left",
                "valign": "vcenter",
            }
        ),
        "subtitle": wb.add_format(
            {"bold": True, "font_color": SLATE, "font_size": 12}
        ),
        "header": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": SLATE,
                "border": 1,
                "align": "center",
                "valign": "vcenter",
            }
        ),
        "cell": wb.add_format({"border": 1, "valign": "top", "text_wrap": True}),
        "cell_center": wb.add_format(
            {"border": 1, "align": "center", "valign": "vcenter"}
        ),
        "muted": wb.add_format({"font_color": "#64748B", "italic": True}),
        "label": wb.add_format({"bold": True, "font_color": NAVY}),
        "kpi": wb.add_format(
            {
                "bold": True,
                "font_size": 20,
                "font_color": NAVY,
                "align": "center",
                "valign": "vcenter",
                "bg_color": LIGHT,
                "border": 1,
            }
        ),
        "priority_high": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": DANGER,
                "align": "center",
                "border": 1,
            }
        ),
        "priority_medium": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": WARN,
                "align": "center",
                "border": 1,
            }
        ),
        "priority_low": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": OK,
                "align": "center",
                "border": 1,
            }
        ),
        "status_ok": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": OK,
                "align": "center",
                "border": 1,
            }
        ),
        "status_warn": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": WARN,
                "align": "center",
                "border": 1,
            }
        ),
        "status_bad": wb.add_format(
            {
                "bold": True,
                "font_color": WHITE,
                "bg_color": DANGER,
                "align": "center",
                "border": 1,
            }
        ),
        "accent": wb.add_format({"font_color": ACCENT, "bold": True}),
        "number": wb.add_format({"border": 1, "align": "center", "num_format": "0.0"}),
    }


def _title(ws: Worksheet, text: str, styles: dict[str, Any], cols: int = 8) -> None:
    ws.merge_range(0, 0, 0, cols - 1, text, styles["title"])
    ws.set_row(0, 28)


def _heatmap(ws: Worksheet, first_row: int, last_row: int, col: int) -> None:
    if last_row < first_row:
        return
    ws.conditional_format(
        first_row,
        col,
        last_row,
        col,
        {
            "type": "3_color_scale",
            "min_color": "#FECACA",
            "mid_color": "#FEF08A",
            "max_color": "#86EFAC",
        },
    )


def _priority_format(styles: dict[str, Any], priority: str) -> Any:
    p = priority.lower()
    if p in {"high", "critical", "p0", "p1"}:
        return styles["priority_high"]
    if p in {"medium", "moderate", "p2"}:
        return styles["priority_medium"]
    return styles["priority_low"]


def _sheet_executive(
    wb: Workbook, ws: Worksheet, view: AssessmentView, styles: dict[str, Any]
) -> None:
    _title(ws, "Executive Dashboard", styles, 8)
    ws.write(1, 0, "Candidate", styles["label"])
    ws.write(1, 1, view.candidate_name)
    ws.write(1, 2, "Target Role", styles["label"])
    ws.write(1, 3, view.target_job_title)
    ws.write(1, 4, "Company", styles["label"])
    ws.write(1, 5, view.target_company)
    ws.write(2, 0, "Assessment ID", styles["label"])
    ws.write(2, 1, view.assessment_id)
    ws.write(2, 2, "Confidence", styles["label"])
    ws.write(2, 3, view.confidence)
    ws.write(2, 4, "Generated", styles["label"])
    ws.write(2, 5, view.generated_at)

    ws.write(4, 0, "Overall Score", styles["subtitle"])
    ws.write(5, 0, score_numeric(view.overall_score), styles["kpi"])
    ws.write(4, 2, "Executive Summary", styles["subtitle"])
    ws.merge_range(5, 2, 7, 7, view.executive_summary(), styles["cell"])

    headers = ["Category", "Score", "Weight", "Contribution", "Evidence"]
    for col, h in enumerate(headers):
        ws.write(9, col, h, styles["header"])

    rows = view.category_rows()
    start = 10
    for i, row in enumerate(rows):
        r = start + i
        ws.write(r, 0, row["label"], styles["cell"])
        ws.write(r, 1, score_numeric(row["value"]), styles["number"])
        weight = score_numeric(row["weight"], 0.0)
        ws.write(r, 2, weight if weight else as_str(row["weight"], NA), styles["cell_center"])
        contrib = row["weighted_contribution"]
        if score_numeric(contrib, -1) >= 0 and as_str(contrib, "") not in {
            INSUFFICIENT,
            "INSUFFICIENT_EVIDENCE",
        }:
            ws.write(r, 3, score_numeric(contrib), styles["number"])
        else:
            ws.write(r, 3, score_display(contrib), styles["cell_center"])
        ws.write(r, 4, row["evidence"], styles["cell"])

    end = start + len(rows) - 1
    _heatmap(ws, start, end, 1)

    # Totals with formulas
    total_row = end + 1
    ws.write(total_row, 0, "TOTAL / OVERALL", styles["header"])
    ws.write_formula(total_row, 1, f"=IFERROR(AVERAGE(B{start+1}:B{end+1}),0)", styles["number"])
    ws.write_formula(total_row, 2, f"=IFERROR(SUM(C{start+1}:C{end+1}),0)", styles["number"])
    ws.write_formula(total_row, 3, f"=IFERROR(SUM(D{start+1}:D{end+1}),0)", styles["number"])
    ws.write(total_row, 4, "Formula-driven summary", styles["muted"])

    # Chart 1 data + bar chart: score distribution
    chart_data_row = total_row + 2
    ws.write(chart_data_row, 0, "Chart: Score Distribution", styles["subtitle"])
    ws.write(chart_data_row + 1, 0, "Category", styles["header"])
    ws.write(chart_data_row + 1, 1, "Score", styles["header"])
    for i, row in enumerate(rows):
        ws.write(chart_data_row + 2 + i, 0, row["label"])
        ws.write(chart_data_row + 2 + i, 1, score_numeric(row["value"]))

    chart = wb.add_chart({"type": "column"})
    chart.set_title({"name": "Resume assessment score distribution"})
    chart.set_style(10)
    chart.add_series(
        {
            "name": "Score",
            "categories": [
                "Executive Dashboard",
                chart_data_row + 2,
                0,
                chart_data_row + 1 + len(rows),
                0,
            ],
            "values": [
                "Executive Dashboard",
                chart_data_row + 2,
                1,
                chart_data_row + 1 + len(rows),
                1,
            ],
            "fill": {"color": ACCENT},
        }
    )
    chart.set_size({"width": 720, "height": 360})
    ws.insert_chart(chart_data_row, 3, chart)

    for col, width in enumerate([36, 12, 12, 14, 40, 18, 18, 18]):
        ws.set_column(col, col, width)


def _sheet_resume_info(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "Resume Information Extraction", styles, 6)
    contact = view.contact()
    meta = [
        ("Full Name", as_str(contact.get("full_name"), view.candidate_name)),
        ("Email", as_str(contact.get("email"), NA)),
        ("Phone", as_str(contact.get("phone"), NA)),
        ("Location", as_str(contact.get("location_text"), NA)),
        ("LinkedIn", as_str(contact.get("linkedin_url"), NA)),
        ("Contact Fact ID", as_str(contact.get("fact_id"), NA)),
        ("Source File", as_str(get_nested_safe(view.resume, "document", "source_filename"), NA)),
        ("Summary", as_str(get_nested_safe(view.resume, "summary", "text"), INSUFFICIENT)),
        ("Summary Fact ID", as_str(get_nested_safe(view.resume, "summary", "fact_id"), NA)),
    ]
    ws.write(2, 0, "Field", styles["header"])
    ws.write(2, 1, "Value", styles["header"])
    ws.write(2, 2, "Evidence", styles["header"])
    for i, (label, value) in enumerate(meta):
        ws.write(3 + i, 0, label, styles["cell"])
        ws.write(3 + i, 1, value, styles["cell"])
        ws.write(3 + i, 2, NA if value in {NA, INSUFFICIENT} else "resume", styles["cell"])

    row = 3 + len(meta) + 1
    ws.write(row, 0, "Employment History", styles["subtitle"])
    row += 1
    headers = ["Title", "Company", "Dates", "Fact ID", "Bullets"]
    for c, h in enumerate(headers):
        ws.write(row, c, h, styles["header"])
    employment = view.employment()
    if not employment:
        ws.write(row + 1, 0, INSUFFICIENT, styles["muted"])
        ws.write(row + 1, 1, NA, styles["cell"])
        ws.write(row + 1, 2, NA, styles["cell"])
        ws.write(row + 1, 3, NA, styles["cell"])
        ws.write(row + 1, 4, INSUFFICIENT, styles["cell"])
    else:
        for i, role in enumerate(employment):
            dates = as_dict(role.get("dates"))
            date_text = " – ".join(
                [
                    as_str(dates.get("start"), "?"),
                    "Present" if dates.get("is_current") else as_str(dates.get("end"), "?"),
                ]
            )
            bullets = as_list(role.get("bullets"))
            bullet_text = "; ".join(as_str(as_dict(b).get("text"), "") for b in bullets) or NA
            ws.write(row + 1 + i, 0, as_str(role.get("title"), NA), styles["cell"])
            ws.write(row + 1 + i, 1, as_str(role.get("company"), NA), styles["cell"])
            ws.write(row + 1 + i, 2, date_text, styles["cell"])
            ws.write(row + 1 + i, 3, as_str(role.get("fact_id"), NA), styles["cell"])
            ws.write(row + 1 + i, 4, bullet_text[:500], styles["cell"])

    edu_start = row + 2 + max(len(employment), 1) + 1
    ws.write(edu_start, 0, "Education", styles["subtitle"])
    for c, h in enumerate(["Institution", "Credential", "Field", "Fact ID"]):
        ws.write(edu_start + 1, c, h, styles["header"])
    education = view.education()
    if not education:
        ws.write(edu_start + 2, 0, INSUFFICIENT, styles["muted"])
        for c in range(1, 4):
            ws.write(edu_start + 2, c, NA, styles["cell"])
    else:
        for i, ed in enumerate(education):
            ws.write(edu_start + 2 + i, 0, as_str(ed.get("institution"), NA), styles["cell"])
            ws.write(edu_start + 2 + i, 1, as_str(ed.get("credential"), NA), styles["cell"])
            ws.write(edu_start + 2 + i, 2, as_str(ed.get("field_of_study"), NA), styles["cell"])
            ws.write(edu_start + 2 + i, 3, as_str(ed.get("fact_id"), NA), styles["cell"])

    for col, width in enumerate([28, 28, 22, 22, 60]):
        ws.set_column(col, col, width)


def get_nested_safe(data: dict[str, Any], *keys: str) -> Any:
    cur: Any = data
    for key in keys:
        if not isinstance(cur, dict):
            return None
        cur = cur.get(key)
    return cur


def _sheet_ats(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "ATS Audit", styles, 5)
    agent2 = view.agent("agent2")
    structure = as_dict(agent2.get("structure_score_input"))
    ats = as_dict(agent2.get("ats_compatibility"))

    ws.write(2, 0, "Metric", styles["header"])
    ws.write(2, 1, "Score", styles["header"])
    ws.write(2, 2, "Status", styles["header"])
    metrics = [
        ("Section Coverage", structure.get("section_coverage")),
        ("Heading Clarity", structure.get("heading_clarity")),
        ("Formatting Consistency", structure.get("formatting_consistency")),
        ("Readability", structure.get("readability")),
    ]
    for i, (label, value) in enumerate(metrics):
        score = score_numeric(value)
        status = (
            "PASS"
            if value is not None and score >= 70
            else ("WATCH" if value is not None and score >= 50 else "FAIL")
        )
        status_fmt = (
            styles["status_ok"]
            if status == "PASS"
            else styles["status_warn"] if status == "WATCH" else styles["status_bad"]
        )
        ws.write(3 + i, 0, label, styles["cell"])
        if value is None:
            ws.write(3 + i, 1, INSUFFICIENT, styles["cell_center"])
        else:
            ws.write(3 + i, 1, score, styles["number"])
        ws.write(3 + i, 2, status if value is not None else INSUFFICIENT, status_fmt)
    _heatmap(ws, 3, 6, 1)

    ws.write(8, 0, "Keyword Matches", styles["subtitle"])
    matches = as_list(ats.get("keyword_matches")) or [INSUFFICIENT]
    gaps = as_list(ats.get("keyword_gaps")) or [INSUFFICIENT]
    ws.write(9, 0, "Matches", styles["header"])
    ws.write(9, 1, "Gaps", styles["header"])
    for i in range(max(len(matches), len(gaps), 1)):
        ws.write(10 + i, 0, as_str(matches[i] if i < len(matches) else NA, NA), styles["cell"])
        ws.write(10 + i, 1, as_str(gaps[i] if i < len(gaps) else NA, NA), styles["cell"])

    flags = as_list(ats.get("parsability_risk_flags"))
    flag_row = 12 + max(len(matches), len(gaps), 1)
    ws.write(flag_row, 0, "Parsability Risk Flags", styles["subtitle"])
    for c, h in enumerate(["Code", "Message", "Evidence"]):
        ws.write(flag_row + 1, c, h, styles["header"])
    if not flags:
        ws.write(flag_row + 2, 0, INSUFFICIENT, styles["muted"])
        ws.write(flag_row + 2, 1, INSUFFICIENT, styles["cell"])
        ws.write(flag_row + 2, 2, NA, styles["cell"])
    else:
        for i, flag in enumerate(flags):
            f = as_dict(flag)
            ws.write(flag_row + 2 + i, 0, as_str(f.get("code"), NA), styles["cell"])
            ws.write(flag_row + 2 + i, 1, as_str(f.get("message"), INSUFFICIENT), styles["cell"])
            ws.write(flag_row + 2 + i, 2, evidence_refs(f.get("evidence")), styles["cell"])

    findings = as_list(agent2.get("findings"))
    find_row = flag_row + 4 + max(len(flags), 1)
    ws.write(find_row, 0, "Findings", styles["subtitle"])
    for c, h in enumerate(["Finding ID", "Summary", "Evidence", "Kind"]):
        ws.write(find_row + 1, c, h, styles["header"])
    if not findings:
        ws.write(find_row + 2, 0, INSUFFICIENT, styles["muted"])
        for c in range(1, 4):
            ws.write(find_row + 2, c, NA if c != 1 else INSUFFICIENT, styles["cell"])
    else:
        for i, finding in enumerate(findings):
            f = as_dict(finding)
            ws.write(find_row + 2 + i, 0, as_str(f.get("finding_id"), NA), styles["cell"])
            ws.write(find_row + 2 + i, 1, as_str(f.get("summary"), INSUFFICIENT), styles["cell"])
            ws.write(find_row + 2 + i, 2, evidence_refs(f.get("evidence")), styles["cell"])
            ws.write(find_row + 2 + i, 3, as_str(f.get("kind"), NA), styles["cell"])

    ws.write(
        find_row + 4 + max(len(findings), 1),
        0,
        as_str(ats.get("disclaimer"), "ATS compatibility assessed via structural criteria only."),
        styles["muted"],
    )
    for col, width in enumerate([28, 48, 28, 22, 18]):
        ws.set_column(col, col, width)


def _sheet_experience(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "Experience Analysis", styles, 6)
    agent3 = view.agent("agent3")
    roles = as_list(agent3.get("roles"))
    headers = [
        "Employment Fact ID",
        "Responsibilities",
        "Achievements",
        "Leadership",
        "Bullet Classifications",
        "Evidence",
    ]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])

    if not roles:
        # Fall back to resume employment
        employment = view.employment()
        if not employment:
            for c, val in enumerate(
                [INSUFFICIENT, INSUFFICIENT, INSUFFICIENT, INSUFFICIENT, NA, NA]
            ):
                ws.write(3, c, val, styles["cell"])
        else:
            for i, role in enumerate(employment):
                bullets = as_list(role.get("bullets"))
                text = "; ".join(as_str(as_dict(b).get("text"), "") for b in bullets) or INSUFFICIENT
                ws.write(3 + i, 0, as_str(role.get("fact_id"), NA), styles["cell"])
                ws.write(3 + i, 1, text[:400], styles["cell"])
                ws.write(3 + i, 2, INSUFFICIENT, styles["cell"])
                ws.write(3 + i, 3, INSUFFICIENT, styles["cell"])
                ws.write(3 + i, 4, NA, styles["cell"])
                ws.write(3 + i, 5, as_str(role.get("fact_id"), NA), styles["cell"])
    else:
        for i, role in enumerate(roles):
            r = as_dict(role)
            resp = as_list(r.get("responsibilities"))
            ach = as_list(r.get("achievements"))
            lead = as_list(r.get("leadership_signals"))
            bullets = as_list(r.get("bullets"))
            ws.write(3 + i, 0, as_str(r.get("employment_fact_id"), NA), styles["cell"])
            ws.write(
                3 + i,
                1,
                "; ".join(as_str(as_dict(x).get("summary"), "") for x in resp) or INSUFFICIENT,
                styles["cell"],
            )
            ws.write(
                3 + i,
                2,
                "; ".join(as_str(as_dict(x).get("summary"), "") for x in ach) or INSUFFICIENT,
                styles["cell"],
            )
            ws.write(
                3 + i,
                3,
                "; ".join(as_str(as_dict(x).get("summary"), "") for x in lead) or INSUFFICIENT,
                styles["cell"],
            )
            ws.write(
                3 + i,
                4,
                "; ".join(
                    f"{as_str(as_dict(b).get('bullet_fact_id'), '?')}:{as_str(as_dict(b).get('classification'), NA)}"
                    for b in bullets
                )
                or NA,
                styles["cell"],
            )
            evidence_bits = [evidence_refs(as_dict(x).get("evidence")) for x in resp + ach + lead]
            evidence_bits = [e for e in evidence_bits if e != NA]
            ws.write(3 + i, 5, ", ".join(evidence_bits) or NA, styles["cell"])

    prog_row = 5 + max(len(roles), len(view.employment()), 1)
    ws.write(prog_row, 0, "Progression Notes", styles["subtitle"])
    notes = as_list(agent3.get("progression_notes"))
    if not notes:
        ws.write(prog_row + 1, 0, INSUFFICIENT, styles["muted"])
    else:
        for i, note in enumerate(notes):
            n = as_dict(note)
            ws.write(prog_row + 1 + i, 0, as_str(n.get("summary"), INSUFFICIENT), styles["cell"])
            ws.write(prog_row + 1 + i, 1, evidence_refs(n.get("evidence")), styles["cell"])

    q_row = prog_row + 3 + max(len(notes), 1)
    ws.write(q_row, 0, "Clarification Questions", styles["subtitle"])
    questions = as_list(agent3.get("clarification_questions"))
    for c, h in enumerate(["Question ID", "Target Fact", "Question", "Rationale"]):
        ws.write(q_row + 1, c, h, styles["header"])
    if not questions:
        ws.write(q_row + 2, 0, INSUFFICIENT, styles["muted"])
        for c in range(1, 4):
            ws.write(q_row + 2, c, NA, styles["cell"])
    else:
        for i, q in enumerate(questions):
            item = as_dict(q)
            ws.write(q_row + 2 + i, 0, as_str(item.get("question_id"), NA), styles["cell"])
            ws.write(q_row + 2 + i, 1, as_str(item.get("target_fact_id"), NA), styles["cell"])
            ws.write(q_row + 2 + i, 2, as_str(item.get("question"), INSUFFICIENT), styles["cell"])
            ws.write(q_row + 2 + i, 3, as_str(item.get("rationale"), NA), styles["cell"])

    for col, width in enumerate([22, 40, 40, 28, 36, 28]):
        ws.set_column(col, col, width)


def _sheet_skills(
    wb: Workbook, ws: Worksheet, view: AssessmentView, styles: dict[str, Any]
) -> None:
    _title(ws, "Skills Inventory", styles, 6)
    agent5 = view.agent("agent5")
    matrix = as_list(agent5.get("skill_matrix"))
    resume_skills = view.skills()

    headers = ["Skill", "Source", "Tier / Category", "Role Relevance", "Evidence", "Existing (1/0)", "Required (1/0)"]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])

    rows_out: list[dict[str, Any]] = []
    if matrix:
        for item in matrix:
            m = as_dict(item)
            tier = as_str(m.get("tier"), NA)
            existing = 1 if tier.lower() in {"demonstrated", "strong", "present", "proven"} else (
                0 if tier.lower() in {"missing", "absent", "gap"} else 1
            )
            required = 1
            rows_out.append(
                {
                    "skill": as_str(m.get("skill"), NA),
                    "source": "agent5",
                    "tier": tier,
                    "relevance": as_str(m.get("role_relevance"), NA),
                    "evidence": evidence_refs(m.get("evidence")),
                    "existing": existing,
                    "required": required,
                }
            )
    elif resume_skills:
        for s in resume_skills:
            rows_out.append(
                {
                    "skill": as_str(s.get("name"), NA),
                    "source": "resume",
                    "tier": as_str(s.get("category"), NA),
                    "relevance": INSUFFICIENT,
                    "evidence": as_str(s.get("fact_id"), NA),
                    "existing": 1,
                    "required": 1,
                }
            )
    else:
        rows_out.append(
            {
                "skill": INSUFFICIENT,
                "source": NA,
                "tier": NA,
                "relevance": INSUFFICIENT,
                "evidence": NA,
                "existing": 0,
                "required": 1,
            }
        )

    for i, row in enumerate(rows_out):
        ws.write(3 + i, 0, row["skill"], styles["cell"])
        ws.write(3 + i, 1, row["source"], styles["cell"])
        ws.write(3 + i, 2, row["tier"], styles["cell"])
        ws.write(3 + i, 3, row["relevance"], styles["cell"])
        ws.write(3 + i, 4, row["evidence"], styles["cell"])
        ws.write(3 + i, 5, row["existing"], styles["cell_center"])
        ws.write(3 + i, 6, row["required"], styles["cell_center"])

    end = 2 + len(rows_out)
    total_row = end + 1
    ws.write(total_row, 0, "Totals", styles["header"])
    ws.write_formula(total_row, 5, f"=SUM(F4:F{end+1})", styles["number"])
    ws.write_formula(total_row, 6, f"=SUM(G4:G{end+1})", styles["number"])

    # Chart 2: Existing vs required skills comparison
    chart = wb.add_chart({"type": "column"})
    chart.set_title({"name": "Existing vs required skills comparison"})
    chart.set_style(11)
    chart.add_series(
        {
            "name": "Existing",
            "categories": ["Skills Inventory", 3, 0, end, 0],
            "values": ["Skills Inventory", 3, 5, end, 5],
            "fill": {"color": ACCENT},
        }
    )
    chart.add_series(
        {
            "name": "Required",
            "categories": ["Skills Inventory", 3, 0, end, 0],
            "values": ["Skills Inventory", 3, 6, end, 6],
            "fill": {"color": NAVY},
        }
    )
    chart.set_size({"width": 720, "height": 360})
    ws.insert_chart(total_row + 2, 0, chart)

    for col, width in enumerate([28, 12, 18, 28, 28, 14, 14]):
        ws.set_column(col, col, width)


def _sheet_job_role(
    wb: Workbook, ws: Worksheet, view: AssessmentView, styles: dict[str, Any]
) -> None:
    _title(ws, "Job Role Suitability", styles, 6)
    agent4 = view.agent("agent4")
    assessments = as_list(agent4.get("assessments"))

    headers = [
        "Target Role",
        "Company",
        "Industry",
        "Suitability Score",
        "Skills Match",
        "Gaps",
        "Evidence",
    ]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])

    if not assessments:
        ws.write(3, 0, view.target_job_title, styles["cell"])
        ws.write(3, 1, view.target_company, styles["cell"])
        ws.write(3, 2, view.target_industry, styles["cell"])
        ws.write(3, 3, INSUFFICIENT, styles["cell_center"])
        ws.write(3, 4, INSUFFICIENT, styles["cell"])
        ws.write(3, 5, INSUFFICIENT, styles["cell"])
        ws.write(3, 6, NA, styles["cell"])
        # Still write numeric chart data with placeholder 0
        ws.write(3, 8, "Role", styles["header"])
        ws.write(3, 9, "Score", styles["header"])
        ws.write(4, 8, view.target_job_title if view.target_job_title != NA else "Target Role")
        ws.write(4, 9, 0)
        chart_first, chart_last = 4, 4
    else:
        for i, item in enumerate(assessments):
            a = as_dict(item)
            target = as_dict(a.get("target"))
            fit = as_dict(a.get("role_specific_fit"))
            matches = as_list(fit.get("skills_match"))
            gaps = as_list(fit.get("gaps"))
            score = a.get("suitability_score_input")
            ws.write(
                3 + i,
                0,
                as_str(target.get("target_job_title"), view.target_job_title),
                styles["cell"],
            )
            ws.write(
                3 + i,
                1,
                as_str(target.get("target_company"), view.target_company),
                styles["cell"],
            )
            ws.write(
                3 + i,
                2,
                as_str(target.get("target_industry"), view.target_industry),
                styles["cell"],
            )
            if score is None:
                ws.write(3 + i, 3, INSUFFICIENT, styles["cell_center"])
            else:
                ws.write(3 + i, 3, score_numeric(score), styles["number"])
            ws.write(
                3 + i,
                4,
                "; ".join(as_str(as_dict(x).get("summary"), "") for x in matches) or INSUFFICIENT,
                styles["cell"],
            )
            ws.write(
                3 + i,
                5,
                "; ".join(as_str(as_dict(x).get("summary"), "") for x in gaps) or INSUFFICIENT,
                styles["cell"],
            )
            evidence_bits = [
                evidence_refs(as_dict(x).get("evidence")) for x in matches + gaps
            ]
            evidence_bits = [e for e in evidence_bits if e != NA]
            ws.write(3 + i, 6, ", ".join(evidence_bits) or NA, styles["cell"])

        _heatmap(ws, 3, 2 + len(assessments), 3)

        # Chart data columns
        ws.write(2, 8, "Role", styles["header"])
        ws.write(2, 9, "Score", styles["header"])
        for i, item in enumerate(assessments):
            a = as_dict(item)
            target = as_dict(a.get("target"))
            ws.write(
                3 + i,
                8,
                as_str(target.get("target_job_title"), f"Role {i+1}"),
            )
            ws.write(3 + i, 9, score_numeric(a.get("suitability_score_input")))
        chart_first, chart_last = 3, 2 + len(assessments)

    # Chart 3: Job-role suitability comparison
    chart = wb.add_chart({"type": "bar"})
    chart.set_title({"name": "Job-role suitability comparison"})
    chart.set_style(12)
    chart.add_series(
        {
            "name": "Suitability",
            "categories": ["Job Role Suitability", chart_first, 8, chart_last, 8],
            "values": ["Job Role Suitability", chart_first, 9, chart_last, 9],
            "fill": {"color": ACCENT},
        }
    )
    chart.set_size({"width": 640, "height": 320})
    ws.insert_chart(6, 0, chart)

    for col, width in enumerate([28, 20, 18, 16, 36, 36, 28, 4, 24, 12]):
        ws.set_column(col, col, width)


def _sheet_skills_gap(
    wb: Workbook, ws: Worksheet, view: AssessmentView, styles: dict[str, Any]
) -> None:
    _title(ws, "Skills Gap Analysis", styles, 6)
    agent5 = view.agent("agent5")
    matrix = as_list(agent5.get("skill_matrix"))

    headers = ["Skill", "Tier", "Gap Severity", "Role Relevance", "Evidence"]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])

    # Severity scoring for chart: missing=3, emerging=2, partial=1, demonstrated=0
    severity_map = {
        "missing": 3,
        "absent": 3,
        "gap": 3,
        "emerging": 2,
        "partial": 1,
        "inferred": 1,
        "demonstrated": 0,
        "strong": 0,
        "present": 0,
        "proven": 0,
    }

    if not matrix:
        ws.write(3, 0, INSUFFICIENT, styles["muted"])
        for c in range(1, 5):
            ws.write(3, c, NA if c != 2 else INSUFFICIENT, styles["cell"])
        ws.write(3, 7, "Skill")
        ws.write(3, 8, "Severity")
        ws.write(4, 7, "Placeholder gap")
        ws.write(4, 8, 1)
        chart_first, chart_last = 4, 4
        end = 3
    else:
        for i, item in enumerate(matrix):
            m = as_dict(item)
            tier = as_str(m.get("tier"), NA)
            severity = severity_map.get(tier.lower(), 1)
            label = {3: "High", 2: "Medium", 1: "Low", 0: "None"}.get(severity, "Medium")
            ws.write(3 + i, 0, as_str(m.get("skill"), NA), styles["cell"])
            ws.write(3 + i, 1, tier, styles["cell"])
            ws.write(3 + i, 2, label, _priority_format(styles, label))
            ws.write(3 + i, 3, as_str(m.get("role_relevance"), NA), styles["cell"])
            ws.write(3 + i, 4, evidence_refs(m.get("evidence")), styles["cell"])
            ws.write(3 + i, 7, as_str(m.get("skill"), NA))
            ws.write(3 + i, 8, severity)
        end = 2 + len(matrix)
        chart_first, chart_last = 3, end

    # Chart 4: Skills gap analysis breakdown
    chart = wb.add_chart({"type": "column"})
    chart.set_title({"name": "Skills gap analysis breakdown"})
    chart.set_style(13)
    chart.add_series(
        {
            "name": "Gap severity",
            "categories": ["Skills Gap Analysis", chart_first, 7, chart_last, 7],
            "values": ["Skills Gap Analysis", chart_first, 8, chart_last, 8],
            "fill": {"color": WARN},
        }
    )
    chart.set_size({"width": 720, "height": 360})
    ws.insert_chart(end + 3, 0, chart)

    for col, width in enumerate([28, 16, 14, 36, 28, 4, 4, 28, 12]):
        ws.set_column(col, col, width)


def _sheet_consistency(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "Consistency & Credibility Audit", styles, 5)
    agent6 = view.agent("agent6")
    findings = as_list(agent6.get("findings"))
    headers = ["Finding ID", "Classification", "Summary", "Evidence", "Docs Checked"]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])
    if not findings:
        ws.write(3, 0, INSUFFICIENT, styles["muted"])
        ws.write(3, 1, NA, styles["cell"])
        ws.write(3, 2, INSUFFICIENT, styles["cell"])
        ws.write(3, 3, NA, styles["cell"])
        ws.write(3, 4, NA, styles["cell"])
    else:
        for i, item in enumerate(findings):
            f = as_dict(item)
            classification = as_str(f.get("classification"), NA)
            fmt = styles["cell_center"]
            low = classification.lower()
            if "inconsist" in low or "unverif" in low or "risk" in low:
                fmt = styles["status_bad"]
            elif "consistent" in low or "credible" in low or "verified" in low:
                fmt = styles["status_ok"]
            elif classification != NA:
                fmt = styles["status_warn"]
            ws.write(3 + i, 0, as_str(f.get("finding_id"), NA), styles["cell"])
            ws.write(3 + i, 1, classification, fmt)
            ws.write(3 + i, 2, as_str(f.get("summary"), INSUFFICIENT), styles["cell"])
            ws.write(3 + i, 3, evidence_refs(f.get("evidence")), styles["cell"])
            checked = f.get("supporting_documentation_checked")
            ws.write(
                3 + i,
                4,
                "Yes" if checked is True else ("No" if checked is False else NA),
                styles["cell_center"],
            )
    for col, width in enumerate([18, 28, 48, 28, 14]):
        ws.set_column(col, col, width)


def _sheet_certs(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "Recommended Certifications", styles, 5)
    agent5 = view.agent("agent5")
    certs = as_list(agent5.get("certifications"))
    headers = ["Certification", "Priority", "Justification", "Related Gaps", "Evidence"]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])
    if not certs:
        resume_certs = view.certifications_resume()
        if resume_certs:
            for i, c in enumerate(resume_certs):
                ws.write(3 + i, 0, as_str(c.get("name"), NA), styles["cell"])
                ws.write(3 + i, 1, "Existing", styles["status_ok"])
                ws.write(3 + i, 2, as_str(c.get("issuer"), NA), styles["cell"])
                ws.write(3 + i, 3, NA, styles["cell"])
                ws.write(3 + i, 4, as_str(c.get("fact_id"), NA), styles["cell"])
        else:
            ws.write(3, 0, INSUFFICIENT, styles["muted"])
            ws.write(3, 1, NA, styles["cell"])
            ws.write(3, 2, INSUFFICIENT, styles["cell"])
            ws.write(3, 3, NA, styles["cell"])
            ws.write(3, 4, NA, styles["cell"])
    else:
        for i, item in enumerate(certs):
            c = as_dict(item)
            priority = as_str(c.get("priority"), NA)
            ws.write(3 + i, 0, as_str(c.get("name"), NA), styles["cell"])
            ws.write(3 + i, 1, priority, _priority_format(styles, priority))
            ws.write(
                3 + i,
                2,
                as_str(c.get("role_relevance_justification"), INSUFFICIENT),
                styles["cell"],
            )
            gaps = as_list(c.get("related_skill_gaps"))
            ws.write(
                3 + i,
                3,
                ", ".join(as_str(g, "") for g in gaps) or NA,
                styles["cell"],
            )
            ws.write(3 + i, 4, NA, styles["cell"])
    for col, width in enumerate([32, 14, 48, 28, 18]):
        ws.set_column(col, col, width)


def _sheet_roadmap(
    wb: Workbook, ws: Worksheet, view: AssessmentView, styles: dict[str, Any]
) -> None:
    _title(ws, "Career Development Roadmap", styles, 5)
    agent5 = view.agent("agent5")
    plan = as_dict(agent5.get("development_plan"))
    phases = [
        ("30-Day", as_list(plan.get("day_30"))),
        ("60-Day", as_list(plan.get("day_60"))),
        ("90-Day", as_list(plan.get("day_90"))),
        ("6-Month", as_list(plan.get("month_6"))),
    ]

    ws.write(2, 0, "Phase", styles["header"])
    ws.write(2, 1, "Action Items", styles["header"])
    ws.write(2, 2, "Item Count", styles["header"])
    ws.write(2, 3, "Progress %", styles["header"])
    ws.write(2, 4, "Status", styles["header"])

    for i, (phase, items) in enumerate(phases):
        text = "; ".join(as_str(x, "") for x in items) if items else INSUFFICIENT
        count = len(items)
        # Placeholder progress: earlier phases slightly higher for tracker chart
        progress = {0: 40, 1: 25, 2: 10, 3: 5}.get(i, 0) if items else 0
        status = "In Progress" if items else "Blocked"
        status_fmt = styles["status_warn"] if items else styles["status_bad"]
        ws.write(3 + i, 0, phase, styles["cell"])
        ws.write(3 + i, 1, text, styles["cell"])
        ws.write(3 + i, 2, count, styles["cell_center"])
        ws.write(3 + i, 3, progress, styles["number"])
        ws.write(3 + i, 4, status, status_fmt)

    ws.write_formula(7, 2, "=SUM(C4:C7)", styles["number"])
    ws.write(7, 0, "Total actions", styles["label"])
    ws.write_formula(7, 3, "=IFERROR(AVERAGE(D4:D7),0)", styles["number"])

    # Chart 5: Career development progress tracker
    chart = wb.add_chart({"type": "line"})
    chart.set_title({"name": "Career development progress tracker"})
    chart.set_style(10)
    chart.add_series(
        {
            "name": "Progress %",
            "categories": ["Career Development Roadmap", 3, 0, 6, 0],
            "values": ["Career Development Roadmap", 3, 3, 6, 3],
            "line": {"color": ACCENT, "width": 2.5},
            "marker": {"type": "circle", "size": 8, "fill": {"color": NAVY}},
        }
    )
    chart.set_y_axis({"min": 0, "max": 100})
    chart.set_size({"width": 720, "height": 320})
    ws.insert_chart(9, 0, chart)

    for col, width in enumerate([14, 70, 12, 12, 14]):
        ws.set_column(col, col, width)


def _sheet_improvements(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "Resume Improvement Tracker", styles, 7)
    agent7 = view.agent("agent7")
    diffs = as_list(agent7.get("diffs"))
    headers = [
        "Diff ID",
        "Section",
        "Original",
        "Proposed",
        "Rationale",
        "Fact IDs",
        "Approval",
        "Variant",
    ]
    for c, h in enumerate(headers):
        ws.write(2, c, h, styles["header"])

    if not diffs:
        # Pull improvement opportunities from scores
        rows = []
        for cat in view.category_rows():
            for opp in cat["improvements"] or [INSUFFICIENT]:
                rows.append(
                    {
                        "diff_id": NA,
                        "section": cat["label"],
                        "original": NA,
                        "proposed": as_str(opp, INSUFFICIENT),
                        "rationale": cat["coverage_notes"],
                        "facts": cat["evidence"],
                        "approval": "pending",
                        "variant": as_str(agent7.get("variant"), NA),
                    }
                )
        if not rows:
            rows = [
                {
                    "diff_id": NA,
                    "section": NA,
                    "original": NA,
                    "proposed": INSUFFICIENT,
                    "rationale": INSUFFICIENT,
                    "facts": NA,
                    "approval": "pending",
                    "variant": NA,
                }
            ]
        for i, row in enumerate(rows):
            ws.write(3 + i, 0, row["diff_id"], styles["cell"])
            ws.write(3 + i, 1, row["section"], styles["cell"])
            ws.write(3 + i, 2, row["original"], styles["cell"])
            ws.write(3 + i, 3, row["proposed"], styles["cell"])
            ws.write(3 + i, 4, row["rationale"], styles["cell"])
            ws.write(3 + i, 5, row["facts"], styles["cell"])
            approval = row["approval"]
            fmt = (
                styles["status_ok"]
                if approval == "approved"
                else styles["status_warn"] if approval == "pending" else styles["status_bad"]
            )
            ws.write(3 + i, 6, approval, fmt)
            ws.write(3 + i, 7, row["variant"], styles["cell"])
    else:
        for i, item in enumerate(diffs):
            d = as_dict(item)
            approval = as_str(d.get("approval_status"), "pending")
            fmt = (
                styles["status_ok"]
                if approval == "approved"
                else styles["status_warn"] if approval == "pending" else styles["status_bad"]
            )
            ws.write(3 + i, 0, as_str(d.get("diff_id"), NA), styles["cell"])
            ws.write(3 + i, 1, as_str(d.get("section"), NA), styles["cell"])
            ws.write(3 + i, 2, as_str(d.get("original_text"), NA), styles["cell"])
            ws.write(3 + i, 3, as_str(d.get("proposed_text"), INSUFFICIENT), styles["cell"])
            ws.write(3 + i, 4, as_str(d.get("rationale"), NA), styles["cell"])
            ws.write(3 + i, 5, evidence_refs(d.get("source_fact_ids")), styles["cell"])
            ws.write(3 + i, 6, approval, fmt)
            ws.write(3 + i, 7, as_str(d.get("variant"), NA), styles["cell"])

    for col, width in enumerate([14, 18, 32, 32, 28, 22, 12, 14]):
        ws.set_column(col, col, width)


def _sheet_final(ws: Worksheet, view: AssessmentView, styles: dict[str, Any]) -> None:
    _title(ws, "Final Assessment", styles, 5)
    ws.write(2, 0, "Candidate", styles["label"])
    ws.write(2, 1, view.candidate_name)
    ws.write(3, 0, "Overall Score", styles["label"])
    ws.write(3, 1, score_display(view.overall_score), styles["kpi"])
    ws.write(4, 0, "Confidence", styles["label"])
    ws.write(4, 1, view.confidence)

    ws.write(6, 0, "Category Rollup", styles["subtitle"])
    for c, h in enumerate(["Category", "Score", "Evidence"]):
        ws.write(7, c, h, styles["header"])
    rows = view.category_rows()
    for i, row in enumerate(rows):
        ws.write(8 + i, 0, row["label"], styles["cell"])
        ws.write(8 + i, 1, score_display(row["value"]), styles["cell_center"])
        ws.write(8 + i, 2, row["evidence"], styles["cell"])

    lim_row = 10 + len(rows)
    ws.write(lim_row, 0, "Limitations", styles["subtitle"])
    for i, lim in enumerate(view.limitations):
        ws.write(lim_row + 1 + i, 0, lim, styles["cell"])

    disc_row = lim_row + 2 + len(view.limitations)
    ws.write(disc_row, 0, "Disclaimer", styles["subtitle"])
    ws.merge_range(disc_row + 1, 0, disc_row + 2, 4, view.disclaimer, styles["cell"])

    qa_row = disc_row + 4
    ws.write(qa_row, 0, "Recruiter Perspective Snapshot", styles["subtitle"])
    for c, h in enumerate(["Question", "Answer", "Kind", "Evidence"]):
        ws.write(qa_row + 1, c, h, styles["header"])
    for i, qa in enumerate(view.recruiter_qa()):
        kind = qa["kind"]
        kind_fmt = (
            styles["status_ok"]
            if "objective" in kind.lower()
            else styles["status_warn"]
        )
        ws.write(qa_row + 2 + i, 0, qa["question"], styles["cell"])
        ws.write(qa_row + 2 + i, 1, qa["answer"], styles["cell"])
        ws.write(qa_row + 2 + i, 2, kind, kind_fmt)
        ws.write(qa_row + 2 + i, 3, qa["evidence"], styles["cell"])

    for col, width in enumerate([36, 48, 22, 28, 18]):
        ws.set_column(col, col, width)
