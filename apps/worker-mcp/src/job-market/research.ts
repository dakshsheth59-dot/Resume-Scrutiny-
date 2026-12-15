import type { TargetRoleContext } from "@resume-scrutiny/shared-schemas";
import { fetchCompliantJobListings, type JobApiConfig } from "./api-adapter.js";
import { parseJobDescription, type ParsedJobDescription } from "./jd-parser.js";
import {
  matchTaxonomyProfiles,
  type RoleTaxonomyProfile,
} from "./taxonomy.js";

export interface RoleMarketResearch {
  target: TargetRoleContext;
  parsed_jd?: ParsedJobDescription;
  taxonomy: RoleTaxonomyProfile[];
  api_listings: Awaited<
    ReturnType<typeof fetchCompliantJobListings>
  >["listings"];
  data_sources_used: string[];
  notes: string[];
  required_skills: string[];
  preferred_skills: string[];
  emerging_skills: string[];
}

export async function researchRoleMarket(
  target: TargetRoleContext,
  apiConfig: JobApiConfig,
): Promise<RoleMarketResearch> {
  const data_sources_used: string[] = [];
  const notes: string[] = [];

  let parsed_jd: ParsedJobDescription | undefined;
  if (target.job_description_text?.trim()) {
    parsed_jd = parseJobDescription(target.job_description_text);
    data_sources_used.push("uploaded_job_description");
  }

  const taxonomy = matchTaxonomyProfiles(
    target.target_job_title ?? parsed_jd?.title_guess,
    target.target_industry,
  );
  data_sources_used.push("bundled_onet_esco_taxonomy");

  const api = await fetchCompliantJobListings({
    title: target.target_job_title ?? parsed_jd?.title_guess,
    location: [target.city, target.country].filter(Boolean).join(", "),
    config: apiConfig,
  });
  data_sources_used.push(...api.sources_used);
  notes.push(...api.notes);

  const required_skills = unique([
    ...(parsed_jd?.required_skills ?? []),
    ...taxonomy.flatMap((t) => t.required_skills),
  ]);
  const preferred_skills = unique([
    ...(parsed_jd?.preferred_skills ?? []),
    ...taxonomy.flatMap((t) => t.preferred_skills),
  ]);
  const emerging_skills = unique(taxonomy.flatMap((t) => t.emerging_skills));

  return {
    target,
    parsed_jd,
    taxonomy,
    api_listings: api.listings,
    data_sources_used: unique(data_sources_used),
    notes,
    required_skills,
    preferred_skills,
    emerging_skills,
  };
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}
