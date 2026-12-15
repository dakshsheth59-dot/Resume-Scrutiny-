import {
  CanonicalResumeSchema,
  type Agent1ExtractionResult,
  type CanonicalResume,
} from "@resume-scrutiny/shared-schemas";
import type { ExtractedDocumentText } from "../extractors/types.js";

const SECTION_HEADINGS: Array<{ key: string; patterns: RegExp[] }> = [
  {
    key: "summary",
    patterns: [
      /^professional\s+summary$/i,
      /^summary$/i,
      /^profile$/i,
      /^objective$/i,
    ],
  },
  {
    key: "employment",
    patterns: [
      /^professional\s+experience$/i,
      /^work\s+experience$/i,
      /^experience$/i,
      /^employment$/i,
      /^career\s+history$/i,
    ],
  },
  {
    key: "education",
    patterns: [/^education$/i, /^academic\s+background$/i],
  },
  {
    key: "skills",
    patterns: [
      /^skills$/i,
      /^technical\s+skills$/i,
      /^core\s+competencies$/i,
      /^technologies$/i,
    ],
  },
  {
    key: "certifications",
    patterns: [/^certifications?$/i, /^licenses?\s+&\s+certifications?$/i],
  },
  {
    key: "projects",
    patterns: [/^projects$/i, /^selected\s+projects$/i],
  },
  {
    key: "leadership",
    patterns: [/^leadership$/i, /^leadership\s+experience$/i],
  },
  {
    key: "achievements",
    patterns: [/^achievements$/i, /^awards$/i, /^honors$/i],
  },
  {
    key: "languages",
    patterns: [/^languages$/i],
  },
  {
    key: "publications",
    patterns: [/^publications$/i, /^research$/i],
  },
  {
    key: "memberships",
    patterns: [/^memberships$/i, /^affiliations$/i],
  },
  {
    key: "additional",
    patterns: [/^additional\s+experience$/i, /^additional\s+information$/i],
  },
];

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/;
const DATE_RANGE_RE =
  /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[-–—to]+\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}|Present|Current)/i;
const YEAR_RE = /\b(19|20)\d{2}\b/g;

function normalizeLines(doc: ExtractedDocumentText): string[] {
  if (doc.lines.length > 0) {
    return doc.lines.map((l) => l.text.replace(/\s+/g, " ").trim()).filter(Boolean);
  }
  return doc.plain_text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function matchSection(line: string): string | null {
  const compact = line.replace(/[:：]\s*$/, "").trim();
  if (compact.length > 60) return null;
  for (const section of SECTION_HEADINGS) {
    if (section.patterns.some((p) => p.test(compact))) return section.key;
  }
  return null;
}

function parseDateRange(text: string): {
  start?: string;
  end?: string;
  is_current: boolean;
  raw_text: string;
} | null {
  const m = text.match(DATE_RANGE_RE);
  if (!m) return null;
  const endRaw = m[2]!;
  const is_current = /present|current/i.test(endRaw);
  return {
    start: m[1],
    end: is_current ? undefined : endRaw,
    is_current,
    raw_text: m[0],
  };
}

function monthIndex(label: string): number | null {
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
  const lower = label.toLowerCase();
  for (let i = 0; i < months.length; i++) {
    if (lower.startsWith(months[i]!)) return i;
  }
  const y = lower.match(/^(19|20)\d{2}$/);
  if (y) return 0;
  return null;
}

function toSortable(dateText?: string): number | null {
  if (!dateText) return null;
  if (/present|current/i.test(dateText)) return Number.POSITIVE_INFINITY;
  const m = dateText.match(
    /(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?((?:19|20)\d{2})/i,
  );
  if (!m) return null;
  const year = Number(m[2]);
  const month = m[1] ? (monthIndex(m[1]) ?? 0) : 0;
  return year * 12 + month;
}

/**
 * Agent 1 — deterministic document analysis + canonical fact extraction.
 * LLM enrichment is optional in later phases; this agent never invents employers,
 * dates, or metrics that are absent from the source text.
 */
export function runAgent1Extraction(input: {
  document: ExtractedDocumentText;
  sha256?: string;
}): Agent1ExtractionResult {
  const lines = normalizeLines(input.document);
  const factCounter = { n: 0 };
  const nextFact = (section: string) => {
    factCounter.n += 1;
    return `fact_${section}_${factCounter.n}`;
  };

  const extracted_facts: CanonicalResume["extracted_facts"] = [];
  const ai_observations: CanonicalResume["ai_observations"] = [];
  const formatting_issues: CanonicalResume["formatting_issues"] = [];

  const pushFact = (section: string, text: string) => {
    const fact_id = nextFact(section);
    extracted_facts.push({
      fact_id,
      kind: "extracted_fact",
      section,
      text,
    });
    return fact_id;
  };

  // Sectionize
  const sections = new Map<string, string[]>();
  let current = "header";
  sections.set(current, []);
  for (const line of lines) {
    const section = matchSection(line);
    if (section) {
      current = section;
      if (!sections.has(current)) sections.set(current, []);
      continue;
    }
    sections.get(current)!.push(line);
  }

  const headerLines = sections.get("header") ?? [];
  const emailLine = lines.find((l) => EMAIL_RE.test(l));
  const phoneLine = lines.find((l) => PHONE_RE.test(l));
  const email = emailLine?.match(EMAIL_RE)?.[0];
  const phone = phoneLine?.match(PHONE_RE)?.[0];
  const nameCandidate =
    headerLines.find(
      (l) =>
        !EMAIL_RE.test(l) &&
        !PHONE_RE.test(l) &&
        !/linkedin\.com|github\.com|http/i.test(l) &&
        l.split(" ").length <= 5 &&
        l.length <= 60,
    ) ?? lines[0];

  let contact: CanonicalResume["contact"];
  if (nameCandidate) {
    const fact_id = pushFact("contact", nameCandidate);
    contact = {
      fact_id,
      full_name: nameCandidate,
      email,
      phone,
      location_text: headerLines.find(
        (l) =>
          l !== nameCandidate &&
          !EMAIL_RE.test(l) &&
          !PHONE_RE.test(l) &&
          /[A-Za-z]/.test(l) &&
          l.length < 80,
      ),
      other_links: lines
        .filter((l) => /https?:\/\//i.test(l) || /linkedin\.com|github\.com/i.test(l))
        .map((l) => {
          const m = l.match(/https?:\/\/\S+/i);
          return m?.[0];
        })
        .filter((u): u is string => Boolean(u)),
    };
  }

  const summaryLines = sections.get("summary") ?? [];
  const summaryText = summaryLines.join(" ").trim();
  const summary = summaryText
    ? {
        fact_id: pushFact("summary", summaryText),
        text: summaryText,
      }
    : undefined;

  // Employment blocks: title/company line + date line + bullets
  const employment: CanonicalResume["employment"] = [];
  const empLines = sections.get("employment") ?? [];
  let i = 0;
  while (i < empLines.length) {
    const line = empLines[i]!;
    if (line.startsWith("•") || line.startsWith("-") || line.startsWith("*")) {
      i += 1;
      continue;
    }
    const datesFromLine = parseDateRange(line);
    let title = line;
    let company = "Unknown company";
    let dates = datesFromLine;
    let consumed = 1;

    if (line.includes("|")) {
      const parts = line.split("|").map((p) => p.trim());
      title = parts[0] || title;
      company = parts[1] || company;
      if (parts[2] && !dates) dates = parseDateRange(parts[2]) ?? dates;
    } else if (line.includes(" at ")) {
      const [t, c] = line.split(/\sat\s/i);
      title = t?.trim() || title;
      company = c?.trim() || company;
    } else if (line.includes(",")) {
      const parts = line.split(",").map((p) => p.trim());
      if (parts.length >= 2) {
        title = parts[0]!;
        company = parts.slice(1).join(", ");
      }
    }

    const next = empLines[i + 1];
    if (next && !dates) {
      const d = parseDateRange(next);
      if (d) {
        dates = d;
        consumed = 2;
      }
    }

    const bullets: Array<{ fact_id: string; text: string }> = [];
    let j = i + consumed;
    while (j < empLines.length) {
      const b = empLines[j]!;
      const isBullet =
        /^[•\-\*\u2022]/.test(b) ||
        (!matchSection(b) &&
          !parseDateRange(b) &&
          !/\|/.test(b) &&
          b.length > 40 &&
          bullets.length > 0);
      // Stop when next role heading-like line appears (short line with date on following)
      if (
        !b.startsWith("•") &&
        !b.startsWith("-") &&
        !b.startsWith("*") &&
        parseDateRange(empLines[j + 1] ?? "") &&
        b.length < 80
      ) {
        break;
      }
      if (
        b.startsWith("•") ||
        b.startsWith("-") ||
        b.startsWith("*") ||
        (isBullet && !parseDateRange(b))
      ) {
        const text = b.replace(/^[•\-\*\u2022]\s*/, "").trim();
        if (text) {
          bullets.push({ fact_id: pushFact("employment_bullet", text), text });
        }
        j += 1;
        continue;
      }
      if (bullets.length === 0 && !parseDateRange(b) && b.length > 20) {
        // first non-bullet narrative line after header — treat as bullet
        bullets.push({ fact_id: pushFact("employment_bullet", b), text: b });
        j += 1;
        continue;
      }
      break;
    }

    const roleFact = pushFact(
      "employment",
      `${title} @ ${company}${dates?.raw_text ? ` (${dates.raw_text})` : ""}`,
    );
    employment.push({
      fact_id: roleFact,
      title,
      company: company.replace(DATE_RANGE_RE, "").trim() || "Unknown company",
      dates: dates ?? { is_current: false },
      bullets,
    });
    i = Math.max(j, i + consumed);
  }

  // Education
  const education: CanonicalResume["education"] = [];
  for (const line of sections.get("education") ?? []) {
    if (line.startsWith("•") || line.startsWith("-")) continue;
    const dates = parseDateRange(line);
    education.push({
      fact_id: pushFact("education", line),
      institution: line.split(",")[0]?.trim() || line,
      credential: line,
      dates: dates ?? undefined,
      details: [],
    });
  }

  // Skills
  const technical_skills: CanonicalResume["technical_skills"] = [];
  const soft_skills: CanonicalResume["soft_skills"] = [];
  const skillSoftHints =
    /communication|leadership|teamwork|collaboration|stakeholder|presentation/i;
  for (const line of sections.get("skills") ?? []) {
    const parts = line.split(/[,•|/]/).map((p) => p.trim()).filter(Boolean);
    for (const name of parts) {
      if (name.length < 2 || name.length > 60) continue;
      const fact_id = pushFact("skill", name);
      if (skillSoftHints.test(name)) {
        soft_skills.push({ fact_id, name, category: "soft" });
      } else {
        technical_skills.push({ fact_id, name, category: "technical" });
      }
    }
  }

  const certifications = (sections.get("certifications") ?? [])
    .filter((l) => l.length > 2)
    .map((name) => ({
      fact_id: pushFact("certification", name),
      name: name.replace(/^[•\-]\s*/, ""),
    }));

  const projects = (sections.get("projects") ?? [])
    .filter((l) => !l.startsWith("•") && l.length > 2)
    .map((name) => ({
      fact_id: pushFact("project", name),
      name,
      bullets: [] as Array<{ fact_id: string; text: string }>,
    }));

  const leadership = (sections.get("leadership") ?? []).map((text) => ({
    fact_id: pushFact("leadership", text),
    text: text.replace(/^[•\-]\s*/, ""),
  }));

  const achievements = (sections.get("achievements") ?? []).map((text) => ({
    fact_id: pushFact("achievement", text),
    text: text.replace(/^[•\-]\s*/, ""),
  }));

  const languages = (sections.get("languages") ?? []).flatMap((line) =>
    line
      .split(/[,•|/]/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((language) => ({
        fact_id: pushFact("language", language),
        language,
      })),
  );

  const research_publications = (sections.get("publications") ?? []).map(
    (title) => ({
      fact_id: pushFact("publication", title),
      title,
    }),
  );

  const memberships = (sections.get("memberships") ?? []).map((organization) => ({
    fact_id: pushFact("membership", organization),
    organization,
  }));

  const additional_experience = (sections.get("additional") ?? []).map(
    (text) => ({
      fact_id: pushFact("additional", text),
      text: text.replace(/^[•\-]\s*/, ""),
    }),
  );

  // Observations & formatting issues (not facts)
  for (const note of input.document.structural_notes) {
    ai_observations.push({
      observation_id: `obs_structure_${ai_observations.length + 1}`,
      kind: "ai_observation",
      section: "structure",
      text: note,
      related_fact_ids: [],
    });
    formatting_issues.push({
      code: "structural_note",
      severity: "warning",
      message: note,
      related_fact_ids: [],
    });
  }

  const knownSections = new Set(sections.keys());
  for (const required of ["employment", "education", "skills"]) {
    if (!knownSections.has(required) || (sections.get(required)?.length ?? 0) === 0) {
      formatting_issues.push({
        code: "missing_section",
        severity: "warning",
        message: `Missing or empty section: ${required}`,
        related_fact_ids: [],
      });
    }
  }

  // Date overlap / gap analysis on employment
  type DatedRole = {
    role: (typeof employment)[number];
    start: number | null;
    end: number | null;
  };
  const dated: DatedRole[] = employment
    .map((role) => ({
      role,
      start: toSortable(role.dates.start),
      end: role.dates.is_current
        ? Number.POSITIVE_INFINITY
        : toSortable(role.dates.end),
    }))
    .filter((r): r is DatedRole & { start: number } => r.start != null);

  dated.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  for (let idx = 1; idx < dated.length; idx++) {
    const prev = dated[idx - 1]!;
    const curr = dated[idx]!;
    if (
      prev.start != null &&
      prev.end != null &&
      curr.start != null &&
      curr.start < prev.end &&
      prev.end !== Number.POSITIVE_INFINITY
    ) {
      formatting_issues.push({
        code: "overlapping_dates",
        severity: "warning",
        message: `Overlapping employment dates between "${prev.role.title}" and "${curr.role.title}"`,
        related_fact_ids: [prev.role.fact_id, curr.role.fact_id],
      });
    }
    if (
      prev.end != null &&
      curr.start != null &&
      Number.isFinite(prev.end) &&
      curr.start - prev.end > 6
    ) {
      formatting_issues.push({
        code: "unexplained_gap",
        severity: "info",
        message: `Possible unexplained gap before "${curr.role.title}"`,
        related_fact_ids: [prev.role.fact_id, curr.role.fact_id],
      });
    }
  }

  for (const role of employment) {
    for (const bullet of role.bullets) {
      const vague =
        /responsible for|helped with|worked on|various|several|many tasks/i.test(
          bullet.text,
        ) && !YEAR_RE.test(bullet.text) && !/\d/.test(bullet.text);
      if (vague) {
        ai_observations.push({
          observation_id: `obs_vague_${ai_observations.length + 1}`,
          kind: "ai_observation",
          section: "employment",
          text: `Vague bullet without measurable outcome: "${bullet.text}"`,
          related_fact_ids: [bullet.fact_id],
        });
      }
    }
  }

  if (!summary) {
    formatting_issues.push({
      code: "missing_summary",
      severity: "info",
      message: "No professional summary section detected",
      related_fact_ids: [],
    });
  }

  const resume = CanonicalResumeSchema.parse({
    schema_version: "1.0.0",
    document: {
      source_filename: input.document.filename,
      mime_type: input.document.mime_type,
      page_count: input.document.page_count,
      sha256: input.sha256,
    },
    contact,
    summary,
    employment,
    education,
    qualifications: [],
    certifications,
    technical_skills,
    soft_skills,
    projects,
    internships: [],
    leadership,
    achievements,
    memberships,
    research_publications,
    languages,
    additional_experience,
    extracted_facts,
    ai_observations,
    formatting_issues,
  });

  return {
    agent_id: "agent_1_extraction",
    resume,
  };
}
