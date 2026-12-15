import { z } from "zod";
import { generateAndStoreReport } from "../../reports/generate-and-store.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const generatePdfInputSchema = {
  assessment_id: z.string().min(1),
};

export const generatePdfHandler = withMcpAudit(
  "generate_pdf_report",
  async (args: { assessment_id: string }) => {
    const { env, auth } = getMcpState();
    return generateAndStoreReport(env, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      kind: "pdf",
    });
  },
);
