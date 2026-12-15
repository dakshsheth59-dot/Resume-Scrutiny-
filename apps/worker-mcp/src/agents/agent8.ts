import {
  Agent8ReportResultSchema,
  type Agent2AtsStructureResult,
  type Agent3ExperienceResult,
  type Agent4JobMarketResult,
  type Agent5SkillsGapResult,
  type Agent6ConsistencyResult,
  type Agent7RewriteResult,
  type Agent8ReportResult,
  type AssessmentScoreResult,
  type CanonicalResume,
} from "@resume-scrutiny/shared-schemas";
import { assertAgentOutputSafe } from "./guarded.js";

function anchorFacts(resume: CanonicalResume): string[] {
  const ids = [
    ...(resume.contact ? [resume.contact.fact_id] : []),
    ...resume.employment.map((e) => e.fact_id),
    ...resume.extracted_facts.slice(0, 5).map((f) => f.fact_id),
  ];
  return ids.length > 0 ? [...new Set(ids)] : ["fact_report_anchor_1"];
}

/**
 * Agent 8 — final recruiter synthesis (10 perspective questions).
 * Labels every insight as objective_finding or subjective_judgement.
 */
export function runAgent8Report(input: {
  resume: CanonicalResume;
  scores?: AssessmentScoreResult;
  agent2?: Agent2AtsStructureResult;
  agent3?: Agent3ExperienceResult;
  agent4?: Agent4JobMarketResult;
  agent5?: Agent5SkillsGapResult;
  agent6?: Agent6ConsistencyResult;
  agent7?: Agent7RewriteResult;
}): Agent8ReportResult {
  const facts = anchorFacts(input.resume);
  const titles = input.resume.employment.map((r) => r.title);
  const topSkills = [
    ...input.resume.technical_skills.map((s) => s.name),
    ...input.resume.soft_skills.map((s) => s.name),
  ].slice(0, 8);
  const accomplishmentCount =
    input.agent3?.roles.flatMap((r) =>
      r.bullets.filter((b) => b.classification === "Accomplishment"),
    ).length ?? 0;
  const clarificationCount = input.agent3?.clarification_questions.length ?? 0;
  const riskFindings =
    input.agent6?.findings.filter(
      (f) =>
        f.classification === "Potential discrepancy" ||
        f.classification === "Unsupported claim" ||
        f.classification === "Requires clarification",
    ) ?? [];
  const bestRoles =
    input.agent4?.assessments
      .slice()
      .sort(
        (a, b) =>
          (b.suitability_score_input ?? 0) - (a.suitability_score_input ?? 0),
      )
      .slice(0, 3)
      .map((a) => a.target.target_job_title ?? "unspecified role") ?? titles.slice(0, 2);

  const missingSkills =
    input.agent5?.skill_matrix
      .filter(
        (s) =>
          s.tier === "Missing or not demonstrated" ||
          s.tier === "Mentioned but not sufficiently evidenced",
      )
      .map((s) => s.skill)
      .slice(0, 5) ?? [];

  const pendingRewrites =
    input.agent7?.diffs.filter((d) => d.approval_status === "pending").length ??
    0;

  const recruiter_perspective: Agent8ReportResult["recruiter_perspective"] = [
    {
      question: "professional_positioning",
      answer:
        titles.length > 0
          ? `Candidate is positioned around ${titles[0]}${titles[1] ? ` with prior experience as ${titles[1]}` : ""}.`
          : "Professional positioning is unclear because employment titles were not extracted.",
      kind: "objective_finding",
      evidence: { fact_ids: facts },
    },
    {
      question: "strongest_capabilities",
      answer:
        topSkills.length > 0
          ? `Strongest evidenced capability signals include: ${topSkills.join(", ")}.`
          : "Few explicit skills were extracted from the resume.",
      kind: "objective_finding",
      evidence: {
        fact_ids:
          input.resume.technical_skills[0]?.fact_id
            ? input.resume.technical_skills.slice(0, 3).map((s) => s.fact_id)
            : facts,
      },
    },
    {
      question: "employer_value_proposition",
      answer:
        accomplishmentCount > 0
          ? `Value proposition is strongest where accomplishment-classified bullets already exist (${accomplishmentCount} detected).`
          : "Employer value proposition is currently duty-heavy; quantified outcomes need candidate clarification before stronger claims.",
      kind: accomplishmentCount > 0 ? "objective_finding" : "subjective_judgement",
      evidence: { fact_ids: facts },
    },
    {
      question: "best_matching_job_roles",
      answer:
        bestRoles.length > 0
          ? `Best-matching roles from current evidence: ${bestRoles.join("; ")}.`
          : "No target-role assessments were available yet.",
      kind: "objective_finding",
      evidence: { fact_ids: facts },
    },
    {
      question: "biggest_professional_weaknesses",
      answer:
        missingSkills.length > 0
          ? `Largest evidenced skill gaps versus target expectations: ${missingSkills.join(", ")}.`
          : clarificationCount > 0
            ? `${clarificationCount} bullets lack measurable outcomes and weaken achievement proof.`
            : "No dominant skill-gap pattern was identified from current agent outputs.",
      kind: "objective_finding",
      evidence: { fact_ids: facts },
    },
    {
      question: "recruiter_concerns",
      answer:
        riskFindings.length > 0
          ? `Recruiter follow-ups likely around ${riskFindings.length} consistency items (clarification/unsupported/discrepancy labels only).`
          : "No elevated consistency risk labels were raised.",
      kind: "objective_finding",
      evidence: {
        fact_ids:
          riskFindings[0]?.evidence.fact_ids ?? facts,
      },
    },
    {
      question: "adequacy_of_demonstrated_achievements",
      answer:
        accomplishmentCount > 0
          ? `Demonstrated achievements are partially present (${accomplishmentCount} accomplishment bullets).`
          : "Demonstrated achievements appear inadequate for senior screening without added confirmed metrics.",
      kind: "objective_finding",
      evidence: { fact_ids: facts },
    },
    {
      question: "career_progression_logic",
      answer:
        titles.length >= 2
          ? `Career progression sequence observed: ${titles.join(" → ")}.`
          : "Career progression logic is limited by sparse extracted role history.",
      kind: "objective_finding",
      evidence: {
        fact_ids:
          input.resume.employment.length > 0
            ? input.resume.employment.map((e) => e.fact_id)
            : facts,
      },
    },
    {
      question: "critical_missing_information",
      answer:
        clarificationCount > 0 || missingSkills.length > 0
          ? `Critical missing information includes unquantified bullets (${clarificationCount}) and/or target skill gaps (${missingSkills.join(", ") || "n/a"}).`
          : "No critical missing-information flags beyond normal resume completeness checks.",
      kind: "objective_finding",
      evidence: { fact_ids: facts },
    },
    {
      question: "priority_fixes_before_applying",
      answer:
        [
          clarificationCount > 0
            ? "Confirm measurable outcomes for duty-only bullets"
            : null,
          missingSkills[0]
            ? `Address priority skill gap: ${missingSkills[0]}`
            : null,
          pendingRewrites > 0
            ? `Review ${pendingRewrites} pending rewrite diffs before export`
            : null,
          input.agent2?.ats_compatibility.parsability_risk_flags[0]
            ? `Resolve ATS structural flag: ${input.agent2.ats_compatibility.parsability_risk_flags[0].code}`
            : null,
        ]
          .filter(Boolean)
          .join("; ") ||
        "Prioritize a targeted proofread and confirm contact/ATS section order.",
      kind: "subjective_judgement",
      evidence: { fact_ids: facts },
    },
  ];

  const overall =
    input.scores && typeof input.scores.overall === "number"
      ? String(input.scores.overall)
      : "n/a";

  const executive_summary = [
    `Executive assessment for ${input.resume.contact?.full_name ?? "candidate"}.`,
    `Diagnostic overall score: ${overall}.`,
    `Roles analysed: ${titles.length}; accomplishment bullets: ${accomplishmentCount}; consistency follow-ups: ${riskFindings.length}.`,
    `Scores are diagnostic indicators, not hiring probabilities.`,
  ].join(" ");

  const result = Agent8ReportResultSchema.parse({
    agent_id: "agent_8_report",
    recruiter_perspective,
    executive_summary,
  });
  assertAgentOutputSafe(result);
  return result;
}
