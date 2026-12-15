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
  compareJobDescriptionHandler,
  compareJobDescriptionInputSchema,
} from "./tools/compare-job-description.js";
import {
  deleteAssessmentHandler,
  deleteAssessmentInputSchema,
} from "./tools/delete-assessment.js";
import {
  evaluateRoleSuitabilityHandler,
  evaluateRoleSuitabilityInputSchema,
} from "./tools/evaluate-role-suitability.js";
import {
  extractResumeHandler,
  extractResumeInputSchema,
} from "./tools/extract-resume.js";
import {
  generateCareerRoadmapHandler,
  generateCareerRoadmapInputSchema,
} from "./tools/generate-career-roadmap.js";
import {
  identifySkillsGapsHandler,
  identifySkillsGapsInputSchema,
} from "./tools/identify-skills-gaps.js";
import {
  recommendCertificationsHandler,
  recommendCertificationsInputSchema,
} from "./tools/recommend-certifications.js";
import {
  researchJobMarketHandler,
  researchJobMarketInputSchema,
} from "./tools/research-job-market.js";
import {
  retrieveAssessmentHandler,
  retrieveAssessmentInputSchema,
} from "./tools/retrieve-assessment.js";
import {
  generateExcelHandler,
  generateExcelInputSchema,
} from "./tools/generate-excel.js";
import {
  generatePdfHandler,
  generatePdfInputSchema,
} from "./tools/generate-pdf.js";
import {
  rewriteResumeHandler,
  rewriteResumeInputSchema,
} from "./tools/rewrite-resume.js";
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
    version: "0.6.0",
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
    "research_job_market",
    {
      description:
        "Compliant job-market research using uploaded JD signals, optional Adzuna API, and bundled O*NET/ESCO taxonomy fallback.",
      inputSchema: researchJobMarketInputSchema,
    },
    researchJobMarketHandler,
  );

  server.registerTool(
    "compare_job_description",
    {
      description:
        "Compare an uploaded/pasted job description against the candidate resume (Agent 4).",
      inputSchema: compareJobDescriptionInputSchema,
    },
    compareJobDescriptionHandler,
  );

  server.registerTool(
    "evaluate_role_suitability",
    {
      description:
        "Produce separate suitability assessments for one or more target roles (Agent 4).",
      inputSchema: evaluateRoleSuitabilityInputSchema,
    },
    evaluateRoleSuitabilityHandler,
  );

  server.registerTool(
    "identify_skills_gaps",
    {
      description:
        "Build a 5-tier skills evidence matrix for the target role (Agent 5).",
      inputSchema: identifySkillsGapsInputSchema,
    },
    identifySkillsGapsHandler,
  );

  server.registerTool(
    "recommend_certifications",
    {
      description:
        "Recommend role-justified certifications with priority and gap linkage (Agent 5).",
      inputSchema: recommendCertificationsInputSchema,
    },
    recommendCertificationsHandler,
  );

  server.registerTool(
    "generate_career_roadmap",
    {
      description:
        "Generate 30/60/90-day and 6-month career development roadmap (Agent 5).",
      inputSchema: generateCareerRoadmapInputSchema,
    },
    generateCareerRoadmapHandler,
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
    "rewrite_resume",
    {
      description:
        "Agent 7 fact-bound resume rewriter (5 variants). Rejects fabricated metrics; supports approve/reject diff updates in D1.",
      inputSchema: rewriteResumeInputSchema,
    },
    rewriteResumeHandler,
  );

  server.registerTool(
    "generate_excel_assessment",
    {
      description:
        "Generate the 12-sheet Excel workbook (5 charts) via report-service, store in R2, and log report_artifacts in D1.",
      inputSchema: generateExcelInputSchema,
    },
    generateExcelHandler,
  );

  server.registerTool(
    "generate_pdf_report",
    {
      description:
        "Generate the 17-section corporate PDF via report-service, store in R2, and log report_artifacts in D1.",
      inputSchema: generatePdfInputSchema,
    },
    generatePdfHandler,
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
