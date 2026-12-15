import {
  getAssessmentForUser,
  getExtractedResume,
} from "../db/assessments.js";
import {
  getAssessmentScoresJson,
  getLatestAgentOutputs,
} from "../db/artifacts.js";
import { loadAssessmentTargets } from "../db/targets.js";

function mapAgentKey(agentId: string): string | null {
  if (agentId.includes("agent_2") || agentId === "agent_2_ats_structure")
    return "agent2";
  if (agentId.includes("agent_3") || agentId === "agent_3_experience")
    return "agent3";
  if (agentId.includes("agent_4") || agentId === "agent_4_job_market")
    return "agent4";
  if (agentId.includes("agent_5") || agentId === "agent_5_skills_gap")
    return "agent5";
  if (agentId.includes("agent_6") || agentId === "agent_6_consistency")
    return "agent6";
  if (agentId.includes("agent_7") || agentId === "agent_7_rewriter")
    return "agent7";
  if (agentId.includes("agent_8") || agentId === "agent_8_report")
    return "agent8";
  return null;
}

export async function buildReportPayload(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<Record<string, unknown>> {
  const assessment = await getAssessmentForUser(db, userId, assessmentId);
  if (!assessment) {
    throw new Error("Assessment not found for user");
  }

  const resume = await getExtractedResume(db, userId, assessmentId);
  if (!resume) {
    throw new Error("Extracted resume not found for user");
  }

  const scores = await getAssessmentScoresJson(db, userId, assessmentId);
  const rawAgents = await getLatestAgentOutputs(db, userId, assessmentId);
  const agents: Record<string, unknown> = {};
  for (const [agentId, output] of Object.entries(rawAgents)) {
    const mapped = mapAgentKey(agentId);
    if (mapped && agents[mapped] === undefined) {
      agents[mapped] = output;
    }
  }

  const targets = await loadAssessmentTargets(db, userId, assessmentId);
  const target = targets[0] ?? {
    target_job_title: assessment.target_job_title,
    target_company: assessment.target_company,
    target_industry: assessment.target_industry,
    country: assessment.country,
    city: assessment.city,
    seniority: assessment.seniority,
  };

  const candidateName = resume.contact?.full_name ?? "Candidate";

  return {
    assessment_id: assessmentId,
    candidate_name: candidateName,
    target,
    resume,
    scores,
    agents,
    generated_at: new Date().toISOString(),
  };
}
