import { McpServer } from "@modelcontextprotocol/server";
import {
  analyseAchievementsHandler,
  analyseAchievementsInputSchema,
} from "./tools/analyse-achievements.js";
import {
  analyseExperienceHandler,
  analyseExperienceInputSchema,
} from "./tools/analyse-experience.js";
import {
  analyseStructureHandler,
  analyseStructureInputSchema,
} from "./tools/analyse-structure.js";
import {
  auditConsistencyHandler,
  auditConsistencyInputSchema,
} from "./tools/audit-consistency.js";
import {
  deleteAssessmentHandler,
  deleteAssessmentInputSchema,
} from "./tools/delete-assessment.js";
import {
  extractResumeHandler,
  extractResumeInputSchema,
} from "./tools/extract-resume.js";
import {
  retrieveAssessmentHandler,
  retrieveAssessmentInputSchema,
} from "./tools/retrieve-assessment.js";
import {
  runAtsAuditHandler,
  runAtsAuditInputSchema,
} from "./tools/run-ats-audit.js";
import {
  saveAssessmentHandler,
  saveAssessmentInputSchema,
} from "./tools/save-assessment.js";
import {
  uploadResumeHandler,
  uploadResumeInputSchema,
} from "./tools/upload-resume.js";

/**
 * Fresh McpServer factory per request (Cloudflare agents createMcpHandler contract).
 */
export function createResumeScrutinyMcpServer(): McpServer {
  const server = new McpServer({
    name: "resume-scrutiny-mcp",
    version: "0.3.0",
  });

  server.registerTool(
    "upload_resume",
    {
      description:
        "Upload a PDF or DOCX resume (base64, max 10 MB) into user-scoped R2 and create/update an assessment.",
      inputSchema: uploadResumeInputSchema,
    },
    uploadResumeHandler,
  );

  server.registerTool(
    "extract_resume_information",
    {
      description:
        "Run Agent 1 extraction on the uploaded resume for an assessment (PDF/DOCX → CanonicalResume with fact_ids).",
      inputSchema: extractResumeInputSchema,
    },
    extractResumeHandler,
  );

  server.registerTool(
    "analyse_resume_structure",
    {
      description:
        "Agent 2 structural analysis: section coverage, headings, formatting, readability.",
      inputSchema: analyseStructureInputSchema,
    },
    analyseStructureHandler,
  );

  server.registerTool(
    "run_ats_audit",
    {
      description:
        "Agent 2 ATS compatibility audit using transparent structural/parsing criteria (not proprietary ATS vendor scores).",
      inputSchema: runAtsAuditInputSchema,
    },
    runAtsAuditHandler,
  );

  server.registerTool(
    "analyse_professional_experience",
    {
      description:
        "Agent 3 professional experience analysis with bullet classifications and clarification questions.",
      inputSchema: analyseExperienceInputSchema,
    },
    analyseExperienceHandler,
  );

  server.registerTool(
    "analyse_achievements",
    {
      description:
        "Agent 3 achievement-focused view of employment bullets with metric clarification prompts.",
      inputSchema: analyseAchievementsInputSchema,
    },
    analyseAchievementsHandler,
  );

  server.registerTool(
    "audit_resume_consistency",
    {
      description:
        "Agent 6 consistency/credibility audit using only the five approved classification labels.",
      inputSchema: auditConsistencyInputSchema,
    },
    auditConsistencyHandler,
  );

  server.registerTool(
    "save_candidate_assessment",
    {
      description:
        "Persist a candidate assessment bundle snapshot for the authenticated user.",
      inputSchema: saveAssessmentInputSchema,
    },
    saveAssessmentHandler,
  );

  server.registerTool(
    "retrieve_previous_assessment",
    {
      description:
        "Retrieve a previous assessment (or list assessments) scoped to the authenticated user.",
      inputSchema: retrieveAssessmentInputSchema,
    },
    retrieveAssessmentHandler,
  );

  server.registerTool(
    "delete_candidate_assessment",
    {
      description:
        "Hard-delete an assessment: remove all R2 objects under the user/assessment prefix and cascade-delete D1 rows.",
      inputSchema: deleteAssessmentInputSchema,
    },
    deleteAssessmentHandler,
  );

  return server;
}
