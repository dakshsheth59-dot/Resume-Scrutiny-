import type {
  AgentConflict,
  AssessmentScoreResult,
  ApprovalStatus,
  CanonicalResume,
  TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";
import { API_BASE_URL, USER_ID } from "./config.js";
import type {
  AgentBundle,
  AssessmentDetail,
  AssessmentSummary,
  ClarificationAnswer,
  ReportArtifact,
  RewriteProposal,
} from "./types.js";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type Json = Record<string, unknown>;

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-User-Id", USER_ID);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  const contentType = res.headers.get("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    const data = (await res.json()) as Json;
    if (!res.ok || data.ok === false) {
      throw new ApiError(
        String(data.error ?? data.message ?? `Request failed (${res.status})`),
        res.status,
        data,
      );
    }
    return data as T;
  }

  if (!res.ok) {
    throw new ApiError(`Request failed (${res.status})`, res.status);
  }

  return res as unknown as T;
}

export async function getHealth(): Promise<{ ok: boolean; user_id?: string }> {
  return request("/api/health");
}

export async function listAssessments(): Promise<AssessmentSummary[]> {
  const data = await request<{ assessments: AssessmentSummary[] }>(
    "/api/assessments",
  );
  return data.assessments ?? [];
}

export async function getAssessment(assessmentId: string): Promise<unknown> {
  const data = await request<{ data: unknown }>(
    `/api/assessments/${encodeURIComponent(assessmentId)}`,
  );
  return data.data;
}

export async function deleteAssessment(assessmentId: string): Promise<void> {
  await request(`/api/assessments/${encodeURIComponent(assessmentId)}`, {
    method: "DELETE",
  });
}

export async function uploadResume(input: {
  filename: string;
  mime_type: string;
  content_base64: string;
  job_description_text?: string;
  target_job_title?: string;
  target_company?: string;
  target_industry?: string;
  country?: string;
  city?: string;
  seniority?: string;
  salary_min?: number;
  salary_max?: number;
  salary_currency?: string;
}): Promise<{ assessment_id: string; document_id: string }> {
  return request("/api/assessments/upload", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function extractResume(
  assessmentId: string,
): Promise<{ resume: CanonicalResume }> {
  return request(`/api/assessments/${encodeURIComponent(assessmentId)}/extract`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getAssessmentDetail(
  assessmentId: string,
): Promise<AssessmentDetail> {
  try {
    return await request<AssessmentDetail>(
      `/api/assessments/${encodeURIComponent(assessmentId)}/detail`,
    );
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 404) throw err;
    // Fallback when detail route is not yet wired
    const data = (await getAssessment(assessmentId)) as {
      assessment?: AssessmentSummary & Record<string, unknown>;
      document?: Record<string, unknown> | null;
      extracted_resume?: CanonicalResume | null;
      agent_executions?: AssessmentDetail["agent_executions"];
    };
    const artifacts = await listArtifacts(assessmentId).catch(() => []);
    return {
      assessment: data.assessment ?? {
        assessment_id: assessmentId,
        status: "unknown",
      },
      document: data.document,
      extracted_resume: data.extracted_resume,
      agent_executions: data.agent_executions ?? [],
      artifacts,
      scores: null,
      agents: {},
      rewrite_proposals: [],
      targets: [],
    };
  }
}

export async function runCore(
  assessmentId: string,
  targets?: TargetRoleContext[],
): Promise<{
  conflicts: AgentConflict[];
  scores: AssessmentScoreResult;
  agents: AgentBundle;
  duration_ms?: number;
}> {
  const data = await request<{
    conflicts: AgentConflict[];
    scores: AssessmentScoreResult;
    agents: {
      agent2: AgentBundle["agent_2_ats_structure"];
      agent3: AgentBundle["agent_3_experience"];
      agent4: AgentBundle["agent_4_job_market"];
      agent5: AgentBundle["agent_5_skills_gap"];
      agent6: AgentBundle["agent_6_consistency"];
      agent7: AgentBundle["agent_7_rewriter"];
      agent8: AgentBundle["agent_8_report"];
    };
    duration_ms?: number;
  }>(`/api/assessments/${encodeURIComponent(assessmentId)}/run-core`, {
    method: "POST",
    body: JSON.stringify(targets ? { targets } : {}),
  });

  return {
    conflicts: data.conflicts ?? [],
    scores: data.scores,
    duration_ms: data.duration_ms,
    agents: {
      agent_2_ats_structure: data.agents.agent2,
      agent_3_experience: data.agents.agent3,
      agent_4_job_market: data.agents.agent4,
      agent_5_skills_gap: data.agents.agent5,
      agent_6_consistency: data.agents.agent6,
      agent_7_rewriter: data.agents.agent7,
      agent_8_report: data.agents.agent8,
      ...(data.conflicts?.length
        ? { agent_0_orchestrator: { conflicts: data.conflicts } }
        : {}),
    },
  };
}

export async function startWorkflow(
  assessmentId: string,
): Promise<{ instance_id: string }> {
  return request(`/api/assessments/${encodeURIComponent(assessmentId)}/workflow`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getWorkflowStatus(
  assessmentId: string,
  instanceId: string,
): Promise<{ status: unknown }> {
  return request(
    `/api/assessments/${encodeURIComponent(assessmentId)}/workflow/${encodeURIComponent(instanceId)}`,
  );
}

export async function listArtifacts(
  assessmentId: string,
): Promise<ReportArtifact[]> {
  const data = await request<{ artifacts: ReportArtifact[] }>(
    `/api/assessments/${encodeURIComponent(assessmentId)}/artifacts`,
  );
  return data.artifacts ?? [];
}

export async function generateReport(
  assessmentId: string,
  kind: "excel" | "pdf",
): Promise<{ artifact_id?: string; r2_key?: string }> {
  return request(
    `/api/assessments/${encodeURIComponent(assessmentId)}/reports/${kind}`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function artifactDownloadUrl(
  assessmentId: string,
  artifactId: string,
): string {
  return `${API_BASE_URL}/api/assessments/${encodeURIComponent(assessmentId)}/artifacts/${encodeURIComponent(artifactId)}/download`;
}

export async function downloadArtifact(
  assessmentId: string,
  artifactId: string,
  filename: string,
): Promise<void> {
  const res = await fetch(artifactDownloadUrl(assessmentId, artifactId), {
    headers: { "X-User-Id": USER_ID },
  });
  if (!res.ok) {
    throw new ApiError(`Download failed (${res.status})`, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function postRewrites(
  assessmentId: string,
  body: {
    variant?: string;
    all_variants?: boolean;
    clarifications?: ClarificationAnswer[];
    proposal_id?: string;
    diff_id?: string;
    approval_status?: ApprovalStatus;
  },
): Promise<{
  proposal_id?: string;
  result?: unknown;
  results?: unknown;
  updated_diff?: unknown;
  proposal_ids?: string[];
}> {
  return request(
    `/api/assessments/${encodeURIComponent(assessmentId)}/rewrites`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

export async function exportResumeVariant(
  assessmentId: string,
  format: "markdown" | "docx" | "pdf",
  proposalId?: string,
): Promise<{ content?: string; mime_type?: string; note?: string }> {
  return request(
    `/api/assessments/${encodeURIComponent(assessmentId)}/exports/${format}`,
    {
      method: "POST",
      body: JSON.stringify(proposalId ? { proposal_id: proposalId } : {}),
    },
  );
}

export function normalizeProposals(
  proposals: RewriteProposal[] | undefined,
  fallback?: AgentBundle["agent_7_rewriter"],
): RewriteProposal[] {
  if (proposals && proposals.length > 0) return proposals;
  if (fallback?.diffs?.length) {
    return [
      {
        proposal_id: "local-agent7",
        variant: fallback.variant,
        diffs: fallback.diffs,
      },
    ];
  }
  return [];
}
