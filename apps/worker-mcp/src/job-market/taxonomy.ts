/**
 * Bundled role taxonomy fallback inspired by public O*NET / ESCO occupation
 * frameworks. This is offline, ToS-safe reference data — not a scrape.
 */

export interface RoleTaxonomyProfile {
  role_key: string;
  titles: string[];
  industry_hints: string[];
  required_skills: string[];
  preferred_skills: string[];
  emerging_skills: string[];
  certifications: Array<{
    name: string;
    priority: "Critical" | "High" | "Medium";
    justification: string;
  }>;
  seniority_signals: string[];
}

export const ROLE_TAXONOMY: RoleTaxonomyProfile[] = [
  {
    role_key: "software_engineer",
    titles: [
      "software engineer",
      "software developer",
      "backend engineer",
      "full stack engineer",
      "fullstack engineer",
      "application developer",
    ],
    industry_hints: ["technology", "saas", "software"],
    required_skills: [
      "TypeScript",
      "JavaScript",
      "Python",
      "SQL",
      "Git",
      "REST APIs",
      "unit testing",
      "CI/CD",
    ],
    preferred_skills: [
      "Cloudflare Workers",
      "AWS",
      "Docker",
      "PostgreSQL",
      "system design",
      "observability",
    ],
    emerging_skills: [
      "AI-assisted development",
      "edge computing",
      "platform engineering",
    ],
    certifications: [
      {
        name: "AWS Certified Developer – Associate",
        priority: "High",
        justification: "Signals cloud service delivery competence for eng roles.",
      },
      {
        name: "HashiCorp Terraform Associate",
        priority: "Medium",
        justification: "Supports infrastructure-as-code expectations in modern teams.",
      },
    ],
    seniority_signals: ["senior", "staff", "principal", "lead"],
  },
  {
    role_key: "data_analyst",
    titles: [
      "data analyst",
      "business analyst",
      "analytics engineer",
      "bi analyst",
    ],
    industry_hints: ["analytics", "finance", "retail", "healthcare"],
    required_skills: [
      "SQL",
      "Excel",
      "data visualization",
      "Python",
      "statistics",
      "dashboards",
      "stakeholder communication",
    ],
    preferred_skills: [
      "Tableau",
      "Power BI",
      "dbt",
      "A/B testing",
      "Looker",
    ],
    emerging_skills: [
      "LLM-assisted analytics",
      "metrics layer design",
      "self-serve BI governance",
    ],
    certifications: [
      {
        name: "Google Data Analytics Certificate",
        priority: "High",
        justification: "Covers core analytics workflow and SQL/visualization foundations.",
      },
      {
        name: "Tableau Desktop Specialist",
        priority: "Medium",
        justification: "Validates dashboard delivery skills for analyst roles.",
      },
    ],
    seniority_signals: ["senior", "lead", "principal"],
  },
  {
    role_key: "product_manager",
    titles: [
      "product manager",
      "technical product manager",
      "product owner",
    ],
    industry_hints: ["technology", "saas", "consumer"],
    required_skills: [
      "roadmap planning",
      "stakeholder management",
      "user research",
      "prioritization",
      "metrics",
      "agile",
      "PRD writing",
    ],
    preferred_skills: [
      "SQL",
      "A/B testing",
      "go-to-market",
      "customer interviews",
      "OKRs",
    ],
    emerging_skills: [
      "AI product strategy",
      "experimentation platforms",
      "platform product management",
    ],
    certifications: [
      {
        name: "Pragmatic Institute PMC",
        priority: "Medium",
        justification: "Structured product management frameworks for role readiness.",
      },
      {
        name: "Certified Scrum Product Owner (CSPO)",
        priority: "Medium",
        justification: "Aligns with agile delivery expectations for PM roles.",
      },
    ],
    seniority_signals: ["senior", "group", "director", "principal"],
  },
  {
    role_key: "devops_engineer",
    titles: [
      "devops engineer",
      "site reliability engineer",
      "sre",
      "platform engineer",
      "infrastructure engineer",
    ],
    industry_hints: ["technology", "cloud", "saas"],
    required_skills: [
      "CI/CD",
      "Linux",
      "Docker",
      "Kubernetes",
      "Infrastructure as Code",
      "monitoring",
      "networking",
      "Python",
    ],
    preferred_skills: [
      "Terraform",
      "AWS",
      "GCP",
      "incident response",
      "Prometheus",
      "Grafana",
    ],
    emerging_skills: [
      "platform engineering portals",
      "policy-as-code",
      "eBPF observability",
    ],
    certifications: [
      {
        name: "AWS Certified SysOps Administrator – Associate",
        priority: "High",
        justification: "Demonstrates operational cloud reliability skills.",
      },
      {
        name: "Certified Kubernetes Administrator (CKA)",
        priority: "Critical",
        justification: "Directly evidences container orchestration competence.",
      },
    ],
    seniority_signals: ["senior", "staff", "lead", "principal"],
  },
];

export function matchTaxonomyProfiles(
  title?: string,
  industry?: string,
): RoleTaxonomyProfile[] {
  const t = (title ?? "").toLowerCase().trim();
  const ind = (industry ?? "").toLowerCase().trim();
  if (!t && !ind) {
    return [ROLE_TAXONOMY[0]!];
  }

  const scored = ROLE_TAXONOMY.map((profile) => {
    let score = 0;
    for (const candidate of profile.titles) {
      if (t && (t.includes(candidate) || candidate.includes(t))) score += 5;
    }
    for (const hint of profile.industry_hints) {
      if (ind && ind.includes(hint)) score += 2;
    }
    return { profile, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    // Soft fallback: software engineer taxonomy when title unknown.
    return [ROLE_TAXONOMY[0]!];
  }
  return scored.map((s) => s.profile);
}
