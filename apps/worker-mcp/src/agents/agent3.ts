import {
  Agent3ExperienceResultSchema,
  type Agent3ExperienceResult,
  type CanonicalResume,
} from "@resume-scrutiny/shared-schemas";

function classifyBullet(text: string): "Accomplishment" | "Hybrid" | "Activity/Duty only" {
  const hasMetric = /\d|%|\$|€|£/.test(text);
  const hasAction =
    /^(led|built|created|delivered|reduced|increased|improved|launched|designed|implemented|owned|drove)\b/i.test(
      text,
    ) ||
    /\b(led|built|delivered|reduced|increased|improved|launched)\b/i.test(text);
  const dutyOnly =
    /responsible for|duties included|helped with|worked on|assisted with/i.test(
      text,
    );

  if (hasMetric && hasAction) return "Accomplishment";
  if (hasMetric || (hasAction && !dutyOnly)) return "Hybrid";
  return "Activity/Duty only";
}

/**
 * Agent 3 — professional experience & achievement analysis.
 * Missing measurable outcomes produce clarification questions (never invented metrics).
 */
export function runAgent3Experience(
  resume: CanonicalResume,
): Agent3ExperienceResult {
  const roles: Agent3ExperienceResult["roles"] = [];
  const clarification_questions: Agent3ExperienceResult["clarification_questions"] =
    [];
  const progression_notes: Agent3ExperienceResult["progression_notes"] = [];

  for (const role of resume.employment) {
    const responsibilities: Agent3ExperienceResult["roles"][number]["responsibilities"] =
      [];
    const achievements: Agent3ExperienceResult["roles"][number]["achievements"] =
      [];
    const leadership_signals: Agent3ExperienceResult["roles"][number]["leadership_signals"] =
      [];
    const bullets: Agent3ExperienceResult["roles"][number]["bullets"] = [];

    for (const bullet of role.bullets) {
      const classification = classifyBullet(bullet.text);
      bullets.push({
        bullet_fact_id: bullet.fact_id,
        classification,
        notes:
          classification === "Activity/Duty only"
            ? "No measurable outcome detected in source text."
            : undefined,
      });

      if (classification === "Accomplishment" || classification === "Hybrid") {
        achievements.push({
          finding_id: `a3_ach_${achievements.length + 1}`,
          summary: bullet.text,
          evidence: { fact_ids: [bullet.fact_id] },
          kind: "objective_finding",
        });
      } else {
        responsibilities.push({
          finding_id: `a3_resp_${responsibilities.length + 1}`,
          summary: bullet.text,
          evidence: { fact_ids: [bullet.fact_id] },
          kind: "objective_finding",
        });
        clarification_questions.push({
          question_id: `q_${clarification_questions.length + 1}`,
          target_fact_id: bullet.fact_id,
          question: `For "${bullet.text}", what measurable outcome, scale, or business impact can you confirm?`,
          rationale:
            "Bullet is activity/duty oriented without quantified evidence in the resume text.",
        });
      }

      if (/led|managed|mentored|owned|cross-functional|stakeholder/i.test(bullet.text)) {
        leadership_signals.push({
          finding_id: `a3_lead_${leadership_signals.length + 1}`,
          summary: bullet.text,
          evidence: { fact_ids: [bullet.fact_id] },
          kind: "objective_finding",
        });
      }
    }

    roles.push({
      employment_fact_id: role.fact_id,
      responsibilities,
      achievements,
      leadership_signals,
      bullets,
    });
  }

  if (resume.employment.length >= 2) {
    const titles = resume.employment.map((r) => r.title);
    progression_notes.push({
      finding_id: "a3_progression_titles",
      summary: `Role sequence observed: ${titles.join(" → ")}`,
      evidence: { fact_ids: resume.employment.map((r) => r.fact_id) },
      kind: "objective_finding",
    });
  } else if (resume.employment.length === 1) {
    progression_notes.push({
      finding_id: "a3_progression_limited",
      summary: "Only one employment role extracted — progression signals are limited.",
      evidence: { fact_ids: [resume.employment[0]!.fact_id] },
      kind: "objective_finding",
    });
  }

  return Agent3ExperienceResultSchema.parse({
    agent_id: "agent_3_experience",
    roles,
    clarification_questions,
    progression_notes,
  });
}
