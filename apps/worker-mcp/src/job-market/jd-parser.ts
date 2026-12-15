export interface ParsedJobDescription {
  raw_text: string;
  title_guess?: string;
  required_skills: string[];
  preferred_skills: string[];
  qualifications: string[];
  responsibilities: string[];
  keywords: string[];
}

const SKILL_LINE =
  /(?:requirements?|qualifications?|skills?|must have|nice to have|preferred)\s*[:\-]/i;
const BULLET = /^\s*[-•*]|\d+\.\s+/;

/**
 * Parse pasted/uploaded job description text into structured signals.
 * Deterministic — does not invent requirements absent from the JD text.
 */
export function parseJobDescription(text: string): ParsedJobDescription {
  const raw_text = text.replace(/\r\n/g, "\n").trim();
  const lines = raw_text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const title_guess =
    lines.find((l) =>
      /^(job title|role|position)\s*[:\-]/i.test(l),
    )?.replace(/^(job title|role|position)\s*[:\-]\s*/i, "") ??
    lines.find((l) => l.length < 80 && /engineer|manager|analyst|developer|designer/i.test(l));

  const required_skills: string[] = [];
  const preferred_skills: string[] = [];
  const qualifications: string[] = [];
  const responsibilities: string[] = [];
  const keywords = new Set<string>();

  let mode: "required" | "preferred" | "responsibilities" | "qualifications" | null =
    null;

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (/responsibilit|what you.?ll do|about the role/i.test(line)) {
      mode = "responsibilities";
      continue;
    }
    if (/nice to have|preferred|bonus/i.test(line)) {
      mode = "preferred";
      continue;
    }
    if (/requirements?|must have|qualifications?|you have/i.test(line)) {
      mode = /qualification/i.test(line) ? "qualifications" : "required";
      continue;
    }

    const items = splitSkillItems(line);
    if (SKILL_LINE.test(line) || mode === "required" || mode === "preferred") {
      for (const item of items) {
        if (item.length < 2 || item.length > 60) continue;
        keywords.add(item);
        if (mode === "preferred" || /nice to have|preferred/i.test(lower)) {
          preferred_skills.push(item);
        } else {
          required_skills.push(item);
        }
      }
      continue;
    }

    if (mode === "responsibilities" && (BULLET.test(line) || line.length > 40)) {
      responsibilities.push(line.replace(BULLET, "").trim());
      continue;
    }
    if (mode === "qualifications") {
      qualifications.push(line.replace(BULLET, "").trim());
    }
  }

  // Fallback keyword harvest from whole text
  const techHints = [
    "TypeScript",
    "JavaScript",
    "Python",
    "Java",
    "Go",
    "SQL",
    "React",
    "Node.js",
    "AWS",
    "GCP",
    "Azure",
    "Kubernetes",
    "Docker",
    "Terraform",
    "PostgreSQL",
    "CI/CD",
    "GraphQL",
    "Cloudflare",
    "Spark",
    "Tableau",
    "dbt",
  ];
  for (const hint of techHints) {
    if (new RegExp(`\\b${escapeRegExp(hint)}\\b`, "i").test(raw_text)) {
      keywords.add(hint);
      if (!required_skills.includes(hint) && !preferred_skills.includes(hint)) {
        required_skills.push(hint);
      }
    }
  }

  return {
    raw_text,
    title_guess,
    required_skills: unique(required_skills),
    preferred_skills: unique(preferred_skills),
    qualifications: unique(qualifications),
    responsibilities,
    keywords: [...keywords],
  };
}

function splitSkillItems(line: string): string[] {
  const cleaned = line
    .replace(SKILL_LINE, "")
    .replace(BULLET, "")
    .trim();
  if (!cleaned) return [];
  if (/[,|/]/.test(cleaned)) {
    return cleaned.split(/[,|/]/).map((s) => s.trim()).filter(Boolean);
  }
  return [cleaned];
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

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
