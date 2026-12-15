import { z } from "zod";
import {
  createAssessment,
  insertResumeDocument,
} from "../../db/assessments.js";
import { resumeObjectKey } from "../../storage/keys.js";
import { hashAndStoreResume } from "../../storage/r2.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const uploadResumeInputSchema = {
  filename: z.string().min(1).max(255),
  mime_type: z.enum([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]),
  content_base64: z.string().min(1),
  assessment_id: z.string().optional(),
  target_job_title: z.string().optional(),
  target_company: z.string().optional(),
  target_industry: z.string().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
  seniority: z.string().optional(),
  salary_min: z.number().nonnegative().optional(),
  salary_max: z.number().nonnegative().optional(),
  salary_currency: z.string().optional(),
};

function decodeBase64(content: string): Uint8Array {
  const cleaned = content.replace(/^data:[^;]+;base64,/, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export const uploadResumeHandler = withMcpAudit(
  "upload_resume",
  async (args: {
    filename: string;
    mime_type:
      | "application/pdf"
      | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    content_base64: string;
    assessment_id?: string;
    target_job_title?: string;
    target_company?: string;
    target_industry?: string;
    country?: string;
    city?: string;
    seniority?: string;
    salary_min?: number;
    salary_max?: number;
    salary_currency?: string;
  }) => {
    const { env, auth } = getMcpState();
    const bytes = decodeBase64(args.content_base64);

    let assessmentId = args.assessment_id;
    if (!assessmentId) {
      assessmentId = await createAssessment(env.DB, {
        user_id: auth.userId,
        target_job_title: args.target_job_title,
        target_company: args.target_company,
        target_industry: args.target_industry,
        country: args.country,
        city: args.city,
        seniority: args.seniority,
        salary_min: args.salary_min,
        salary_max: args.salary_max,
        salary_currency: args.salary_currency,
      });
    }

    // Provisional document id for key; DB insert returns canonical id — use hash prefix
    const provisionalId = crypto.randomUUID().replace(/-/g, "");
    const key = resumeObjectKey(
      auth.userId,
      assessmentId,
      provisionalId,
      args.filename,
    );

    const stored = await hashAndStoreResume({
      bucket: env.RESUME_BUCKET,
      userId: auth.userId,
      key,
      filename: args.filename,
      mime_type: args.mime_type,
      bytes,
    });

    const documentId = await insertResumeDocument(env.DB, {
      user_id: auth.userId,
      assessment_id: assessmentId,
      r2_key: stored.r2_key,
      filename: stored.filename,
      mime_type: stored.mime_type,
      byte_size: stored.byte_size,
      sha256: stored.sha256,
    });

    return {
      assessment_id: assessmentId,
      document_id: documentId,
      r2_key: stored.r2_key,
      sha256: stored.sha256,
      byte_size: stored.byte_size,
      mime_type: stored.mime_type,
    };
  },
);
