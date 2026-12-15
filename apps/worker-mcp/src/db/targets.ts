import type { TargetRoleContext } from "@resume-scrutiny/shared-schemas";
import { getAssessmentForUser } from "./assessments.js";

export async function loadAssessmentTargets(
  db: D1Database,
  userId: string,
  assessmentId: string,
  extraTargets?: TargetRoleContext[],
): Promise<TargetRoleContext[]> {
  if (extraTargets && extraTargets.length > 0) {
    return extraTargets;
  }

  const row = await getAssessmentForUser(db, userId, assessmentId);
  if (!row) return [{ target_job_title: "Software Engineer" }];

  const target: TargetRoleContext = {
    target_job_title: (row.target_job_title as string) || undefined,
    target_company: (row.target_company as string) || undefined,
    target_industry: (row.target_industry as string) || undefined,
    country: (row.country as string) || undefined,
    city: (row.city as string) || undefined,
    seniority: (row.seniority as string) || undefined,
    salary_range:
      row.salary_min != null || row.salary_max != null
        ? {
            min: (row.salary_min as number) ?? undefined,
            max: (row.salary_max as number) ?? undefined,
            currency: (row.salary_currency as string) || "USD",
          }
        : undefined,
  };

  if (!target.target_job_title) {
    target.target_job_title = "Software Engineer";
  }
  return [target];
}
