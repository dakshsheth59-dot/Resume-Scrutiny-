import {
  Agent6ConsistencyResultSchema,
  type Agent6ConsistencyResult,
  type CanonicalResume,
} from "@resume-scrutiny/shared-schemas";

function toMonth(dateText?: string): number | null {
  if (!dateText) return null;
  if (/present|current/i.test(dateText)) return Number.POSITIVE_INFINITY;
  const m = dateText.match(
    /(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?((?:19|20)\d{2})/i,
  );
  if (!m) return null;
  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  const month = m[1]
    ? months.findIndex((x) => m[1]!.toLowerCase().startsWith(x))
    : 0;
  return Number(m[2]) * 12 + Math.max(0, month);
}

/**
 * Agent 6 — consistency / credibility / risk auditor.
 * Classifications are restricted to the five approved enum labels.
 */
export function runAgent6Consistency(
  resume: CanonicalResume,
  opts?: { supportingDocumentationChecked?: boolean },
): Agent6ConsistencyResult {
  const findings: Agent6ConsistencyResult["findings"] = [];
  const supporting = opts?.supportingDocumentationChecked === true;

  // Employment date consistency
  const dated = resume.employment
    .map((role) => ({
      role,
      start: toMonth(role.dates.start),
      end: role.dates.is_current ? Number.POSITIVE_INFINITY : toMonth(role.dates.end),
    }))
    .filter((r) => r.start != null);

  dated.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));

  for (let i = 1; i < dated.length; i++) {
    const prev = dated[i - 1]!;
    const curr = dated[i]!;
    if (
      prev.end != null &&
      curr.start != null &&
      Number.isFinite(prev.end) &&
      curr.start < prev.end
    ) {
      findings.push({
        finding_id: `a6_overlap_${i}`,
        classification: "Potential discrepancy",
        summary: `Employment dates for "${prev.role.title}" and "${curr.role.title}" appear to overlap.`,
        evidence: {
          fact_ids: [prev.role.fact_id, curr.role.fact_id],
        },
        supporting_documentation_checked: supporting,
      });
    } else if (
      prev.end != null &&
      curr.start != null &&
      Number.isFinite(prev.end) &&
      curr.start - prev.end > 6
    ) {
      findings.push({
        finding_id: `a6_gap_${i}`,
        classification: "Requires clarification",
        summary: `There is an unexplained gap before "${curr.role.title}".`,
        evidence: {
          fact_ids: [prev.role.fact_id, curr.role.fact_id],
        },
        supporting_documentation_checked: supporting,
      });
    }
  }

  // Skill claims vs work history evidence
  for (const skill of resume.technical_skills) {
    const mentionedInWork = resume.employment.some((role) =>
      role.bullets.some((b) =>
        b.text.toLowerCase().includes(skill.name.toLowerCase()),
      ),
    );
    if (!mentionedInWork) {
      findings.push({
        finding_id: `a6_skill_${findings.length + 1}`,
        classification: "Unsupported claim",
        summary: `Skill "${skill.name}" is listed but not evidenced in employment bullets.`,
        evidence: { fact_ids: [skill.fact_id] },
        supporting_documentation_checked: supporting,
      });
    }
  }

  // Metrics in bullets without clear baseline context
  for (const role of resume.employment) {
    for (const bullet of role.bullets) {
      if (/\d+%|\$\d/.test(bullet.text) && !/\b(from|to|vs|baseline|YoY|YTD)\b/i.test(bullet.text)) {
        findings.push({
          finding_id: `a6_metric_${findings.length + 1}`,
          classification: "Requires clarification",
          summary: `Quantified claim lacks baseline/context: "${bullet.text}"`,
          evidence: { fact_ids: [bullet.fact_id] },
          supporting_documentation_checked: supporting,
        });
      }
    }
  }

  // Duplicate achievement text
  const seen = new Map<string, string>();
  for (const role of resume.employment) {
    for (const bullet of role.bullets) {
      const key = bullet.text.toLowerCase().replace(/\s+/g, " ").trim();
      const prior = seen.get(key);
      if (prior) {
        findings.push({
          finding_id: `a6_dup_${findings.length + 1}`,
          classification: "Potential discrepancy",
          summary: "Duplicate achievement text appears under multiple roles.",
          evidence: { fact_ids: [prior, bullet.fact_id] },
          supporting_documentation_checked: supporting,
        });
      } else {
        seen.set(key, bullet.fact_id);
      }
    }
  }

  if (findings.length === 0) {
    const factIds = [
      ...(resume.contact ? [resume.contact.fact_id] : []),
      ...resume.employment.map((e) => e.fact_id),
      ...resume.extracted_facts.slice(0, 3).map((f) => f.fact_id),
    ];
    const unique = [...new Set(factIds)];
    if (unique.length === 0) {
      // Extremely empty resume — still emit an approved label with a synthetic anchor.
      unique.push("fact_empty_resume_1");
    }
    findings.push({
      finding_id: "a6_consistent",
      classification: supporting
        ? "Verified against supplied documentation"
        : "Internally consistent",
      summary: supporting
        ? "No material inconsistencies detected against supplied documentation."
        : "No material internal inconsistencies detected in extracted resume facts.",
      evidence: { fact_ids: unique },
      supporting_documentation_checked: supporting,
    });
  }

  // Ensure we never emit fraud language — schema enforces enum.
  return Agent6ConsistencyResultSchema.parse({
    agent_id: "agent_6_consistency",
    findings,
  });
}
