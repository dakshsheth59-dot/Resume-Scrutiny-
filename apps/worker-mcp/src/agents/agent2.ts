import {
  Agent2AtsStructureResultSchema,
  type Agent2AtsStructureResult,
  type CanonicalResume,
} from "@resume-scrutiny/shared-schemas";

const ATS_DISCLAIMER =
  "ATS compatibility is assessed via structural/parsing criteria only; this does not replicate proprietary ATS vendor scoring algorithms." as const;

/**
 * Agent 2 — ATS & resume structure auditor (deterministic structural criteria).
 */
export function runAgent2AtsStructure(
  resume: CanonicalResume,
): Agent2AtsStructureResult {
  const findings: Agent2AtsStructureResult["findings"] = [];
  const flags: Agent2AtsStructureResult["ats_compatibility"]["parsability_risk_flags"] =
    [];
  const fileNotes: string[] = [];

  const hasContact = Boolean(resume.contact?.email || resume.contact?.phone);
  const hasSummary = Boolean(resume.summary);
  const hasEmployment = resume.employment.length > 0;
  const hasEducation = resume.education.length > 0;
  const hasSkills =
    resume.technical_skills.length + resume.soft_skills.length > 0;

  const coverageBits = [
    hasContact,
    hasSummary,
    hasEmployment,
    hasEducation,
    hasSkills,
  ];
  const section_coverage = Math.round(
    (coverageBits.filter(Boolean).length / coverageBits.length) * 100,
  );

  if (!hasSummary) {
    flags.push({
      code: "weak_or_missing_summary",
      message: "Professional summary section is missing or empty.",
    });
  }
  if (!hasEmployment) {
    flags.push({
      code: "missing_experience_section",
      message: "No employment history section detected.",
    });
  }
  if (!hasContact) {
    flags.push({
      code: "contact_placement",
      message: "Email/phone contact details were not clearly extracted.",
    });
  }

  for (const issue of resume.formatting_issues) {
    if (
      issue.code === "structural_note" ||
      /multi-column|table|header\/footer/i.test(issue.message)
    ) {
      flags.push({
        code: issue.code,
        message: issue.message,
        evidence:
          issue.related_fact_ids.length > 0
            ? { fact_ids: issue.related_fact_ids }
            : undefined,
      });
    }
  }

  // Date format consistency
  const dateFormats = new Set<string>();
  for (const role of resume.employment) {
    const raw = role.dates.raw_text ?? `${role.dates.start ?? ""}-${role.dates.end ?? ""}`;
    if (/[A-Za-z]{3,}\s+\d{4}/.test(raw)) dateFormats.add("mon_yyyy");
    else if (/\d{4}\s*[-–]/.test(raw)) dateFormats.add("yyyy");
    else if (raw.trim()) dateFormats.add("other");
  }
  const formatting_consistency =
    dateFormats.size <= 1 ? 90 : dateFormats.size === 2 ? 65 : 40;
  if (dateFormats.size > 1) {
    flags.push({
      code: "inconsistent_date_formats",
      message: "Employment date formats appear inconsistent across roles.",
      evidence:
        resume.employment.length > 0
          ? { fact_ids: resume.employment.map((e) => e.fact_id) }
          : undefined,
    });
  }

  // Bullet quality / vague language
  let bulletCount = 0;
  let vagueCount = 0;
  for (const role of resume.employment) {
    for (const bullet of role.bullets) {
      bulletCount += 1;
      if (
        /responsible for|helped with|worked on|various duties/i.test(bullet.text) &&
        !/\d/.test(bullet.text)
      ) {
        vagueCount += 1;
        findings.push({
          finding_id: `a2_vague_${findings.length + 1}`,
          summary: `Vague bullet without measurable outcome near role ${role.title}`,
          evidence: { fact_ids: [bullet.fact_id] },
          kind: "objective_finding",
        });
      }
    }
  }
  const readability =
    bulletCount === 0
      ? 50
      : Math.max(30, Math.round(100 - (vagueCount / bulletCount) * 70));

  const heading_clarity = section_coverage >= 80 ? 85 : section_coverage >= 60 ? 70 : 45;

  if (resume.document.mime_type.includes("pdf")) {
    fileNotes.push("PDF source accepted; text-layer extraction used for ATS structural checks.");
  } else {
    fileNotes.push(
      "DOCX source accepted; headers/footers may reduce ATS contact discovery.",
    );
  }

  const keyword_matches = [
    ...resume.technical_skills.map((s) => s.name),
    ...resume.soft_skills.map((s) => s.name),
  ].slice(0, 25);

  // Common role terms often expected for software-ish resumes (transparent heuristic — not a vendor ATS).
  const expectedTerms = [
    "leadership",
    "stakeholder",
    "ci/cd",
    "cloud",
    "typescript",
    "python",
    "sql",
  ];
  const hay = [
    resume.summary?.text ?? "",
    ...resume.employment.flatMap((r) => [
      r.title,
      ...r.bullets.map((b) => b.text),
    ]),
    ...keyword_matches,
  ]
    .join(" ")
    .toLowerCase();
  const keyword_gaps = expectedTerms.filter((t) => !hay.includes(t));

  if (resume.contact?.fact_id) {
    findings.push({
      finding_id: "a2_contact",
      summary: "Contact block detected at document head.",
      evidence: { fact_ids: [resume.contact.fact_id] },
      kind: "objective_finding",
    });
  }

  return Agent2AtsStructureResultSchema.parse({
    agent_id: "agent_2_ats_structure",
    structure_score_input: {
      section_coverage,
      heading_clarity,
      formatting_consistency,
      readability,
    },
    ats_compatibility: {
      parsability_risk_flags: flags,
      keyword_gaps,
      keyword_matches,
      file_compatibility_notes: fileNotes,
      disclaimer: ATS_DISCLAIMER,
    },
    findings,
  });
}
