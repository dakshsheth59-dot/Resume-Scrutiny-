import { z } from "zod";
import { generateAndStoreReport } from "../../reports/generate-and-store.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const generateExcelInputSchema = {
  assessment_id: z.string().min(1),
};

export const generateExcelHandler = withMcpAudit(
  "generate_excel_assessment",
  async (args: { assessment_id: string }) => {
    const { env, auth } = getMcpState();
    return generateAndStoreReport(env, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      kind: "excel",
    });
  },
);
