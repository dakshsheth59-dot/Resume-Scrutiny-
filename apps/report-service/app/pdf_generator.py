"""17-section corporate PDF via WeasyPrint HTML/CSS."""

from __future__ import annotations

from typing import Any
from xml.sax.saxutils import escape

from weasyprint import HTML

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

SECTION_TITLES = [
    "1. Cover page",
    "2. Executive summary",
    "3. Candidate professional profile",
    "4. Resume structure evaluation",
    "5. ATS assessment",
    "6. Employment experience analysis",
    "7. Achievement evaluation",
    "8. Skills and qualifications analysis",
    "9. Job market suitability",
    "10. Recruiter perspective (all 10 questions, objective vs subjective labeled)",
    "11. Consistency and credibility findings",
    "12. Skills gap analysis",
    "13. Recommended career paths",
    "14. Certification recommendations",
    "15. 30/60/90-day & 6-month development roadmap",
    "16. Resume improvement recommendations",
    "17. Final professional assessment (confidence, limitations, disclaimer)",
]


def section_id(index: int) -> str:
    return f"section-{index:02d}"


def build_pdf_html(payload: dict[str, Any] | None) -> str:
    view = AssessmentView(payload)
    sections = [
        _sec_cover(view),
        _sec_exec(view),
        _sec_profile(view),
        _sec_structure(view),
        _sec_ats(view),
        _sec_experience(view),
        _sec_achievements(view),
        _sec_skills(view),
        _sec_job_market(view),
        _sec_recruiter(view),
        _sec_consistency(view),
        _sec_skills_gap(view),
        _sec_career_paths(view),
        _sec_certs(view),
        _sec_roadmap(view),
        _sec_improvements(view),
        _sec_final(view),
    ]
    body = "\n".join(sections)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Resume Scrutiny Assessment — {escape(view.candidate_name)}</title>
  <style>{_css()}</style>
</head>
<body>
  {body}
</body>
</html>
"""


def build_pdf(payload: dict[str, Any] | None) -> bytes:
    html = build_pdf_html(payload)
    return HTML(string=html, base_url=".").write_pdf()


def _css() -> str:
    return """
@page {
  size: Letter;
  margin: 18mm 16mm 20mm 16mm;
  @top-left {
    content: "Resume Scrutiny — Career Intelligence";
    font-size: 9pt;
    color: #64748B;
    font-family: "DejaVu Sans", sans-serif;
  }
  @top-right {
    content: "Confidential assessment report";
    font-size: 9pt;
    color: #64748B;
    font-family: "DejaVu Sans", sans-serif;
  }
  @bottom-center {
    content: "Page " counter(page) " of " counter(pages);
    font-size: 9pt;
    color: #64748B;
    font-family: "DejaVu Sans", sans-serif;
  }
}
@page :first {
  @top-left { content: none; }
  @top-right { content: none; }
}
* { box-sizing: border-box; }
body {
  font-family: "DejaVu Sans", Helvetica, Arial, sans-serif;
  color: #0F172A;
  font-size: 10.5pt;
  line-height: 1.45;
}
h1 {
  color: #0F2C59;
  font-size: 16pt;
  border-bottom: 2px solid #0D9488;
  padding-bottom: 6px;
  margin: 0 0 14px 0;
  page-break-before: always;
}
h1:first-of-type { page-break-before: avoid; }
h2 {
  color: #334155;
  font-size: 12pt;
  margin: 16px 0 8px;
}
p { margin: 0 0 10px; }
.cover {
  min-height: 240mm;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: linear-gradient(160deg, #0F2C59 0%, #1E3A5F 55%, #0F766E 100%);
  color: #F8FAFC;
  padding: 28mm 18mm;
  margin: -18mm -16mm 0 -16mm;
}
.cover h1 {
  color: #F8FAFC;
  border-bottom: 2px solid #5EEAD4;
  font-size: 22pt;
  page-break-before: avoid;
}
.cover .brand {
  font-size: 13pt;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #99F6E4;
  margin-bottom: 18px;
}
.cover .meta { margin-top: 28px; font-size: 11pt; }
.cover .meta div { margin: 4px 0; }
.score-bar {
  height: 12px;
  background: #E2E8F0;
  border-radius: 6px;
  overflow: hidden;
  margin: 4px 0 10px;
}
.score-bar > span {
  display: block;
  height: 100%;
  background: #0D9488;
}
.kpi-row {
  display: flex;
  gap: 12px;
  margin: 12px 0 18px;
}
.kpi {
  flex: 1;
  background: #F1F5F9;
  border-left: 4px solid #0D9488;
  padding: 10px 12px;
}
.kpi .label { font-size: 9pt; color: #64748B; text-transform: uppercase; }
.kpi .value { font-size: 18pt; color: #0F2C59; font-weight: bold; }
table {
  width: 100%;
  border-collapse: collapse;
  margin: 8px 0 16px;
  font-size: 9.5pt;
}
th {
  background: #0F2C59;
  color: #F8FAFC;
  text-align: left;
  padding: 7px 8px;
}
td {
  border-bottom: 1px solid #CBD5E1;
  padding: 6px 8px;
  vertical-align: top;
}
tr:nth-child(even) td { background: #F8FAFC; }
.badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 8.5pt;
  font-weight: bold;
  color: #fff;
}
.badge.objective { background: #15803D; }
.badge.subjective { background: #D97706; }
.badge.high { background: #B91C1C; }
.badge.medium { background: #D97706; }
.badge.low { background: #15803D; }
.muted { color: #64748B; font-style: italic; }
.disclaimer {
  background: #F1F5F9;
  border: 1px solid #CBD5E1;
  padding: 12px;
  font-size: 9pt;
  color: #334155;
}
ul { margin: 6px 0 12px 18px; padding: 0; }
li { margin: 3px 0; }
"""


def _h1(index: int, title: str) -> str:
    return f'<h1 id="{section_id(index)}">{escape(title)}</h1>'


def _score_bar(value: Any) -> str:
    num = score_numeric(value, 0.0)
    width = max(0, min(100, num))
    return (
        f'<div class="score-bar" title="{escape(score_display(value))}">'
        f'<span style="width:{width:.0f}%"></span></div>'
    )


def _table(headers: list[str], rows: list[list[str]]) -> str:
    head = "".join(f"<th>{escape(h)}</th>" for h in headers)
    body_rows = []
    if not rows:
        rows = [[INSUFFICIENT] + [NA] * (len(headers) - 1)]
    for row in rows:
        cells = "".join(f"<td>{escape(as_str(c, NA))}</td>" for c in row)
        body_rows.append(f"<tr>{cells}</tr>")
    return f"<table><thead><tr>{head}</tr></thead><tbody>{''.join(body_rows)}</tbody></table>"


def _sec_cover(view: AssessmentView) -> str:
    return f"""
<section class="cover">
  {_h1(1, SECTION_TITLES[0])}
  <div class="brand">Resume Scrutiny</div>
  <p>Professional assessment report</p>
  <div class="meta">
    <div><strong>Candidate:</strong> {escape(view.candidate_name)}</div>
    <div><strong>Target role:</strong> {escape(view.target_job_title)}</div>
    <div><strong>Company:</strong> {escape(view.target_company)}</div>
    <div><strong>Industry:</strong> {escape(view.target_industry)}</div>
    <div><strong>Assessment ID:</strong> {escape(view.assessment_id)}</div>
    <div><strong>Generated:</strong> {escape(view.generated_at)}</div>
  </div>
</section>
"""


def _sec_exec(view: AssessmentView) -> str:
    overall = score_display(view.overall_score)
    rows = [
        [r["label"], score_display(r["value"]), r["evidence"]]
        for r in view.category_rows()
    ]
    return f"""
<section>
  {_h1(2, SECTION_TITLES[1])}
  <div class="kpi-row">
    <div class="kpi"><div class="label">Overall score</div><div class="value">{escape(overall)}</div></div>
    <div class="kpi"><div class="label">Confidence</div><div class="value">{escape(view.confidence)}</div></div>
    <div class="kpi"><div class="label">Target role</div><div class="value" style="font-size:12pt">{escape(view.target_job_title)}</div></div>
  </div>
  {_score_bar(view.overall_score)}
  <p>{escape(view.executive_summary())}</p>
  <h2>Category scores</h2>
  {_table(["Category", "Score", "Evidence"], rows)}
</section>
"""


def _sec_profile(view: AssessmentView) -> str:
    contact = view.contact()
    summary = as_str(get_path(view.resume, "summary", "text"), INSUFFICIENT)
    rows = [
        ["Name", as_str(contact.get("full_name"), view.candidate_name)],
        ["Email", as_str(contact.get("email"), NA)],
        ["Phone", as_str(contact.get("phone"), NA)],
        ["Location", as_str(contact.get("location_text"), NA)],
        ["LinkedIn", as_str(contact.get("linkedin_url"), NA)],
        ["Contact fact_id", as_str(contact.get("fact_id"), NA)],
    ]
    edu_rows = [
        [
            as_str(e.get("institution"), NA),
            as_str(e.get("credential"), NA),
            as_str(e.get("field_of_study"), NA),
            as_str(e.get("fact_id"), NA),
        ]
        for e in view.education()
    ] or [[INSUFFICIENT, NA, NA, NA]]
    return f"""
<section>
  {_h1(3, SECTION_TITLES[2])}
  <p>{escape(summary)}</p>
  {_table(["Field", "Value"], rows)}
  <h2>Education</h2>
  {_table(["Institution", "Credential", "Field", "Fact ID"], edu_rows)}
</section>
"""


def _sec_structure(view: AssessmentView) -> str:
    agent2 = view.agent("agent2")
    structure = as_dict(agent2.get("structure_score_input"))
    metrics = [
        ("Section coverage", structure.get("section_coverage")),
        ("Heading clarity", structure.get("heading_clarity")),
        ("Formatting consistency", structure.get("formatting_consistency")),
        ("Readability", structure.get("readability")),
    ]
    rows = []
    bars = []
    for label, value in metrics:
        rows.append([label, score_display(value), NA])
        bars.append(
            f"<p><strong>{escape(label)}</strong> — {escape(score_display(value))}</p>{_score_bar(value)}"
        )
    findings = as_list(agent2.get("findings"))
    finding_rows = [
        [
            as_str(as_dict(f).get("finding_id"), NA),
            as_str(as_dict(f).get("summary"), INSUFFICIENT),
            evidence_refs(as_dict(f).get("evidence")),
        ]
        for f in findings
    ] or [[INSUFFICIENT, INSUFFICIENT, NA]]
    return f"""
<section>
  {_h1(4, SECTION_TITLES[3])}
  {''.join(bars)}
  {_table(["Metric", "Score", "Notes"], rows)}
  <h2>Structure findings</h2>
  {_table(["Finding ID", "Summary", "Evidence"], finding_rows)}
</section>
"""


def _sec_ats(view: AssessmentView) -> str:
    agent2 = view.agent("agent2")
    ats = as_dict(agent2.get("ats_compatibility"))
    matches = as_list(ats.get("keyword_matches")) or [INSUFFICIENT]
    gaps = as_list(ats.get("keyword_gaps")) or [INSUFFICIENT]
    flags = as_list(ats.get("parsability_risk_flags"))
    flag_rows = [
        [
            as_str(as_dict(f).get("code"), NA),
            as_str(as_dict(f).get("message"), INSUFFICIENT),
            evidence_refs(as_dict(f).get("evidence")),
        ]
        for f in flags
    ] or [[INSUFFICIENT, INSUFFICIENT, NA]]
    notes = as_list(ats.get("file_compatibility_notes")) or [INSUFFICIENT]
    disclaimer = as_str(
        ats.get("disclaimer"),
        "ATS compatibility is assessed via structural/parsing criteria only.",
    )
    return f"""
<section>
  {_h1(5, SECTION_TITLES[4])}
  <h2>Keyword matches</h2>
  <ul>{''.join(f'<li>{escape(as_str(x, NA))}</li>' for x in matches)}</ul>
  <h2>Keyword gaps</h2>
  <ul>{''.join(f'<li>{escape(as_str(x, NA))}</li>' for x in gaps)}</ul>
  <h2>Parsability risks</h2>
  {_table(["Code", "Message", "Evidence"], flag_rows)}
  <h2>File compatibility notes</h2>
  <ul>{''.join(f'<li>{escape(as_str(x, NA))}</li>' for x in notes)}</ul>
  <div class="disclaimer">{escape(disclaimer)}</div>
</section>
"""


def _sec_experience(view: AssessmentView) -> str:
    agent3 = view.agent("agent3")
    roles = as_list(agent3.get("roles"))
    rows: list[list[str]] = []
    if roles:
        for role in roles:
            r = as_dict(role)
            resp = as_list(r.get("responsibilities"))
            rows.append(
                [
                    as_str(r.get("employment_fact_id"), NA),
                    "; ".join(as_str(as_dict(x).get("summary"), "") for x in resp)
                    or INSUFFICIENT,
                    evidence_refs([as_dict(x).get("evidence") for x in resp]),
                ]
            )
    else:
        for role in view.employment() or [{}]:
            r = as_dict(role)
            bullets = as_list(r.get("bullets"))
            text = (
                "; ".join(as_str(as_dict(b).get("text"), "") for b in bullets)
                or INSUFFICIENT
            )
            rows.append(
                [
                    as_str(r.get("fact_id"), NA),
                    f"{as_str(r.get('title'), NA)} @ {as_str(r.get('company'), NA)} — {text}",
                    as_str(r.get("fact_id"), NA),
                ]
            )
    return f"""
<section>
  {_h1(6, SECTION_TITLES[5])}
  {_table(["Employment Fact ID", "Responsibilities / Role Detail", "Evidence"], rows)}
</section>
"""


def _sec_achievements(view: AssessmentView) -> str:
    agent3 = view.agent("agent3")
    roles = as_list(agent3.get("roles"))
    rows: list[list[str]] = []
    for role in roles:
        r = as_dict(role)
        for ach in as_list(r.get("achievements")):
            a = as_dict(ach)
            rows.append(
                [
                    as_str(r.get("employment_fact_id"), NA),
                    as_str(a.get("summary"), INSUFFICIENT),
                    evidence_refs(a.get("evidence")),
                    as_str(a.get("kind"), NA),
                ]
            )
    if not rows:
        resume_ach = as_list(view.resume.get("achievements"))
        if resume_ach:
            for item in resume_ach:
                a = as_dict(item)
                rows.append(
                    [
                        as_str(a.get("fact_id"), NA),
                        as_str(a.get("text"), INSUFFICIENT),
                        as_str(a.get("fact_id"), NA),
                        "resume",
                    ]
                )
        else:
            rows = [[INSUFFICIENT, INSUFFICIENT, NA, NA]]
    return f"""
<section>
  {_h1(7, SECTION_TITLES[6])}
  {_table(["Role / Fact", "Achievement", "Evidence", "Kind"], rows)}
</section>
"""


def _sec_skills(view: AssessmentView) -> str:
    agent5 = view.agent("agent5")
    matrix = as_list(agent5.get("skill_matrix"))
    rows: list[list[str]] = []
    if matrix:
        for item in matrix:
            m = as_dict(item)
            rows.append(
                [
                    as_str(m.get("skill"), NA),
                    as_str(m.get("tier"), NA),
                    as_str(m.get("role_relevance"), NA),
                    evidence_refs(m.get("evidence")),
                ]
            )
    else:
        for s in view.skills() or [{"name": INSUFFICIENT}]:
            rows.append(
                [
                    as_str(s.get("name"), INSUFFICIENT),
                    as_str(s.get("category"), NA),
                    INSUFFICIENT,
                    as_str(s.get("fact_id"), NA),
                ]
            )
    return f"""
<section>
  {_h1(8, SECTION_TITLES[7])}
  {_table(["Skill", "Tier / Category", "Role relevance", "Evidence"], rows)}
</section>
"""


def _sec_job_market(view: AssessmentView) -> str:
    agent4 = view.agent("agent4")
    assessments = as_list(agent4.get("assessments"))
    blocks: list[str] = []
    if not assessments:
        blocks.append(
            f"<p class='muted'>{escape(INSUFFICIENT)} for job-market suitability. "
            f"Target: {escape(view.target_job_title)} @ {escape(view.target_company)}.</p>"
        )
    for item in assessments:
        a = as_dict(item)
        target = as_dict(a.get("target"))
        fit = as_dict(a.get("role_specific_fit"))
        score = a.get("suitability_score_input")
        title = as_str(target.get("target_job_title"), view.target_job_title)
        blocks.append(f"<h2>{escape(title)}</h2>")
        blocks.append(
            f"<p>Suitability score: <strong>{escape(score_display(score))}</strong></p>"
        )
        blocks.append(_score_bar(score))
        match_rows = [
            [
                as_str(as_dict(x).get("summary"), INSUFFICIENT),
                evidence_refs(as_dict(x).get("evidence")),
            ]
            for x in as_list(fit.get("skills_match"))
        ] or [[INSUFFICIENT, NA]]
        gap_rows = [
            [
                as_str(as_dict(x).get("summary"), INSUFFICIENT),
                evidence_refs(as_dict(x).get("evidence")),
            ]
            for x in as_list(fit.get("gaps"))
        ] or [[INSUFFICIENT, NA]]
        blocks.append("<h2>Skills match</h2>")
        blocks.append(_table(["Finding", "Evidence"], match_rows))
        blocks.append("<h2>Gaps</h2>")
        blocks.append(_table(["Finding", "Evidence"], gap_rows))
        emerging = as_list(fit.get("emerging_skills")) or [INSUFFICIENT]
        blocks.append(
            "<h2>Emerging skills</h2><ul>"
            + "".join(f"<li>{escape(as_str(x, NA))}</li>" for x in emerging)
            + "</ul>"
        )
    return f"""
<section>
  {_h1(9, SECTION_TITLES[8])}
  {''.join(blocks)}
</section>
"""


def _sec_recruiter(view: AssessmentView) -> str:
    rows = []
    for qa in view.recruiter_qa():
        kind = qa["kind"]
        badge_class = "objective" if "objective" in kind.lower() else "subjective"
        label = "objective" if badge_class == "objective" else "subjective"
        rows.append(
            [
                qa["question"],
                qa["answer"],
                f"[{label}] {kind}",
                qa["evidence"],
            ]
        )
    # Also emit explicit HTML badges for text-layer grepping of labels
    detail = []
    for qa in view.recruiter_qa():
        kind = qa["kind"]
        badge_class = "objective" if "objective" in kind.lower() else "subjective"
        label = "objective" if badge_class == "objective" else "subjective"
        detail.append(
            f"<p><strong>{escape(qa['question'])}</strong> "
            f"<span class='badge {badge_class}'>{label}</span></p>"
            f"<p>{escape(qa['answer'])}</p>"
            f"<p class='muted'>Evidence: {escape(qa['evidence'])}</p>"
        )
    return f"""
<section>
  {_h1(10, SECTION_TITLES[9])}
  {''.join(detail)}
  {_table(["Question", "Answer", "Kind", "Evidence"], rows)}
</section>
"""


def _sec_consistency(view: AssessmentView) -> str:
    findings = as_list(view.agent("agent6").get("findings"))
    rows = [
        [
            as_str(as_dict(f).get("finding_id"), NA),
            as_str(as_dict(f).get("classification"), NA),
            as_str(as_dict(f).get("summary"), INSUFFICIENT),
            evidence_refs(as_dict(f).get("evidence")),
        ]
        for f in findings
    ] or [[INSUFFICIENT, NA, INSUFFICIENT, NA]]
    return f"""
<section>
  {_h1(11, SECTION_TITLES[10])}
  {_table(["Finding ID", "Classification", "Summary", "Evidence"], rows)}
</section>
"""


def _sec_skills_gap(view: AssessmentView) -> str:
    matrix = as_list(view.agent("agent5").get("skill_matrix"))
    rows = []
    for item in matrix:
        m = as_dict(item)
        tier = as_str(m.get("tier"), NA)
        severity = "High" if tier.lower() in {"missing", "absent", "gap"} else (
            "Medium" if tier.lower() in {"emerging", "partial", "inferred"} else "Low"
        )
        rows.append(
            [
                as_str(m.get("skill"), NA),
                tier,
                severity,
                as_str(m.get("role_relevance"), NA),
                evidence_refs(m.get("evidence")),
            ]
        )
    if not rows:
        rows = [[INSUFFICIENT, NA, NA, INSUFFICIENT, NA]]
    return f"""
<section>
  {_h1(12, SECTION_TITLES[11])}
  {_table(["Skill", "Tier", "Gap severity", "Relevance", "Evidence"], rows)}
</section>
"""


def _sec_career_paths(view: AssessmentView) -> str:
    agent4 = view.agent("agent4")
    assessments = as_list(agent4.get("assessments"))
    rows = []
    for item in assessments:
        a = as_dict(item)
        target = as_dict(a.get("target"))
        notes = as_list(a.get("general_employability_notes"))
        rows.append(
            [
                as_str(target.get("target_job_title"), view.target_job_title),
                as_str(target.get("target_industry"), view.target_industry),
                score_display(a.get("suitability_score_input")),
                "; ".join(as_str(as_dict(n).get("summary"), "") for n in notes)
                or INSUFFICIENT,
            ]
        )
    if not rows:
        rows = [
            [
                view.target_job_title,
                view.target_industry,
                INSUFFICIENT,
                INSUFFICIENT,
            ]
        ]
    return f"""
<section>
  {_h1(13, SECTION_TITLES[12])}
  <p>Recommended paths are derived from role-suitability assessments and employability notes.</p>
  {_table(["Path / Role", "Industry", "Suitability", "Notes"], rows)}
</section>
"""


def _sec_certs(view: AssessmentView) -> str:
    certs = as_list(view.agent("agent5").get("certifications"))
    rows = [
        [
            as_str(as_dict(c).get("name"), NA),
            as_str(as_dict(c).get("priority"), NA),
            as_str(as_dict(c).get("role_relevance_justification"), INSUFFICIENT),
            ", ".join(
                as_str(g, "") for g in as_list(as_dict(c).get("related_skill_gaps"))
            )
            or NA,
        ]
        for c in certs
    ]
    if not rows:
        resume_certs = view.certifications_resume()
        rows = [
            [
                as_str(c.get("name"), NA),
                "Existing",
                as_str(c.get("issuer"), NA),
                as_str(c.get("fact_id"), NA),
            ]
            for c in resume_certs
        ] or [[INSUFFICIENT, NA, INSUFFICIENT, NA]]
    return f"""
<section>
  {_h1(14, SECTION_TITLES[13])}
  {_table(["Certification", "Priority", "Justification", "Related gaps"], rows)}
</section>
"""


def _sec_roadmap(view: AssessmentView) -> str:
    plan = as_dict(view.agent("agent5").get("development_plan"))
    phases = [
        ("30-day", as_list(plan.get("day_30"))),
        ("60-day", as_list(plan.get("day_60"))),
        ("90-day", as_list(plan.get("day_90"))),
        ("6-month", as_list(plan.get("month_6"))),
    ]
    blocks = []
    for label, items in phases:
        blocks.append(f"<h2>{escape(label)} plan</h2>")
        if items:
            blocks.append(
                "<ul>" + "".join(f"<li>{escape(as_str(x, NA))}</li>" for x in items) + "</ul>"
            )
        else:
            blocks.append(f"<p class='muted'>{escape(INSUFFICIENT)}</p>")
    return f"""
<section>
  {_h1(15, SECTION_TITLES[14])}
  {''.join(blocks)}
</section>
"""


def _sec_improvements(view: AssessmentView) -> str:
    diffs = as_list(view.agent("agent7").get("diffs"))
    rows = [
        [
            as_str(as_dict(d).get("diff_id"), NA),
            as_str(as_dict(d).get("section"), NA),
            as_str(as_dict(d).get("proposed_text"), INSUFFICIENT),
            as_str(as_dict(d).get("rationale"), NA),
            evidence_refs(as_dict(d).get("source_fact_ids")),
            as_str(as_dict(d).get("approval_status"), "pending"),
        ]
        for d in diffs
    ]
    if not rows:
        for cat in view.category_rows():
            for opp in cat["improvements"] or [INSUFFICIENT]:
                rows.append(
                    [
                        NA,
                        cat["label"],
                        as_str(opp, INSUFFICIENT),
                        cat["coverage_notes"],
                        cat["evidence"],
                        "pending",
                    ]
                )
    if not rows:
        rows = [[NA, NA, INSUFFICIENT, INSUFFICIENT, NA, "pending"]]
    return f"""
<section>
  {_h1(16, SECTION_TITLES[15])}
  {_table(["Diff ID", "Section", "Recommendation", "Rationale", "Fact IDs", "Status"], rows)}
</section>
"""


def _sec_final(view: AssessmentView) -> str:
    lims = "".join(f"<li>{escape(x)}</li>" for x in view.limitations)
    cat_rows = [
        [r["label"], score_display(r["value"]), r["evidence"]]
        for r in view.category_rows()
    ]
    return f"""
<section>
  {_h1(17, SECTION_TITLES[16])}
  <div class="kpi-row">
    <div class="kpi"><div class="label">Overall</div><div class="value">{escape(score_display(view.overall_score))}</div></div>
    <div class="kpi"><div class="label">Confidence</div><div class="value">{escape(view.confidence)}</div></div>
  </div>
  {_score_bar(view.overall_score)}
  <h2>Category rollup</h2>
  {_table(["Category", "Score", "Evidence"], cat_rows)}
  <h2>Limitations</h2>
  <ul>{lims}</ul>
  <h2>Disclaimer</h2>
  <div class="disclaimer">{escape(view.disclaimer)}</div>
</section>
"""


def get_path(data: dict[str, Any], *keys: str) -> Any:
    cur: Any = data
    for key in keys:
        if not isinstance(cur, dict):
            return None
        cur = cur.get(key)
    return cur
