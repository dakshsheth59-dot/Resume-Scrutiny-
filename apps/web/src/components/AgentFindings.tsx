import { useState } from "react";
import type { AgentBundle } from "../lib/types.js";
import { Tabs, EmptyState, Badge, Panel } from "./ui.js";

const FINDING_TABS = [
  { id: "agent2", label: "ATS & Structure" },
  { id: "agent3", label: "Experience" },
  { id: "agent4", label: "Job Market" },
  { id: "agent5", label: "Skills Gap" },
  { id: "agent6", label: "Consistency" },
  { id: "agent8", label: "Recruiter" },
] as const;

export function AgentFindings({ agents }: { agents?: AgentBundle }) {
  const [tab, setTab] = useState<(typeof FINDING_TABS)[number]["id"]>("agent2");
  const a2 = agents?.agent_2_ats_structure;
  const a3 = agents?.agent_3_experience;
  const a4 = agents?.agent_4_job_market;
  const a5 = agents?.agent_5_skills_gap;
  const a6 = agents?.agent_6_consistency;
  const a8 = agents?.agent_8_report;

  const hasAny = Boolean(a2 || a3 || a4 || a5 || a6 || a8);
  if (!hasAny) {
    return (
      <EmptyState
        title="No agent findings yet"
        body="Run core analysis to populate tabbed findings from Agents 2–8."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Tabs
        items={[...FINDING_TABS]}
        value={tab}
        onChange={(id) => setTab(id as typeof tab)}
      />

      {tab === "agent2" && a2 ? (
        <Panel className="space-y-4">
          <p className="text-sm text-rs-muted">{a2.ats_compatibility.disclaimer}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(a2.structure_score_input).map(([k, v]) =>
              v != null ? (
                <div key={k} className="rounded-lg bg-rs-bg/40 p-3">
                  <p className="text-xs capitalize text-rs-muted">
                    {k.replaceAll("_", " ")}
                  </p>
                  <p className="font-display text-2xl">{v}</p>
                </div>
              ) : null,
            )}
          </div>
          {a2.ats_compatibility.parsability_risk_flags.length > 0 ? (
            <div>
              <h4 className="mb-2 font-semibold">Parsability flags</h4>
              <ul className="space-y-2">
                {a2.ats_compatibility.parsability_risk_flags.map((f) => (
                  <li
                    key={`${f.code}-${f.message}`}
                    className="rounded-lg border border-rs-line p-3 text-sm"
                  >
                    <Badge tone="warn">{f.code}</Badge>
                    <p className="mt-2 text-rs-muted">{f.message}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="mb-2 font-semibold">Keyword matches</h4>
              <div className="flex flex-wrap gap-2">
                {a2.ats_compatibility.keyword_matches.map((k) => (
                  <Badge key={k} tone="ok">
                    {k}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <h4 className="mb-2 font-semibold">Keyword gaps</h4>
              <div className="flex flex-wrap gap-2">
                {a2.ats_compatibility.keyword_gaps.map((k) => (
                  <Badge key={k} tone="warn">
                    {k}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
          <FindingList
            items={a2.findings.map((f) => ({
              id: f.finding_id,
              title: f.summary,
              meta: f.kind,
            }))}
          />
        </Panel>
      ) : null}

      {tab === "agent3" && a3 ? (
        <Panel className="space-y-4">
          {a3.roles.map((role) => (
            <div
              key={role.employment_fact_id}
              className="rounded-xl border border-rs-line p-4"
            >
              <p className="font-semibold">Role {role.employment_fact_id}</p>
              <div className="mt-3 space-y-2">
                {role.bullets.map((b) => (
                  <div
                    key={b.bullet_fact_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rs-bg/40 px-3 py-2 text-sm"
                  >
                    <span className="text-rs-muted">{b.bullet_fact_id}</span>
                    <Badge tone="accent">{b.classification}</Badge>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <FindingList
            items={a3.progression_notes.map((f) => ({
              id: f.finding_id,
              title: f.summary,
              meta: f.kind,
            }))}
          />
        </Panel>
      ) : null}

      {tab === "agent4" && a4 ? (
        <div className="space-y-3">
          {a4.assessments.map((assessment, idx) => (
            <Panel key={`${assessment.target.target_job_title}-${idx}`}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h4 className="font-display text-xl">
                  {assessment.target.target_job_title || "Target role"}
                </h4>
                {assessment.suitability_score_input != null ? (
                  <Badge tone="accent">
                    Suitability {assessment.suitability_score_input}
                  </Badge>
                ) : null}
              </div>
              <FindingList
                items={[
                  ...assessment.role_specific_fit.skills_match.map((f) => ({
                    id: f.finding_id,
                    title: f.summary,
                    meta: "skills match",
                  })),
                  ...assessment.role_specific_fit.gaps.map((f) => ({
                    id: f.finding_id,
                    title: f.summary,
                    meta: "gap",
                  })),
                ]}
              />
            </Panel>
          ))}
        </div>
      ) : null}

      {tab === "agent5" && a5 ? (
        <Panel className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-rs-muted">
                <tr>
                  <th className="pb-2 font-medium">Skill</th>
                  <th className="pb-2 font-medium">Tier</th>
                  <th className="pb-2 font-medium">Relevance</th>
                </tr>
              </thead>
              <tbody>
                {a5.skill_matrix.map((row) => (
                  <tr key={`${row.skill}-${row.tier}`} className="border-t border-rs-line/60">
                    <td className="py-2 font-medium">{row.skill}</td>
                    <td className="py-2">
                      <Badge tone="neutral">{row.tier}</Badge>
                    </td>
                    <td className="py-2 text-rs-muted">{row.role_relevance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["30 days", a5.development_plan.day_30],
                ["60 days", a5.development_plan.day_60],
                ["90 days", a5.development_plan.day_90],
                ["6 months", a5.development_plan.month_6],
              ] as const
            ).map(([label, items]) => (
              <div key={label} className="rounded-lg bg-rs-bg/40 p-3">
                <p className="mb-2 text-xs uppercase tracking-wide text-rs-muted">
                  {label}
                </p>
                <ul className="space-y-1 text-sm text-rs-ink">
                  {items.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {tab === "agent6" && a6 ? (
        <Panel>
          <FindingList
            items={a6.findings.map((f) => ({
              id: f.finding_id,
              title: f.summary,
              meta: f.classification,
            }))}
          />
        </Panel>
      ) : null}

      {tab === "agent8" && a8 ? (
        <Panel className="space-y-4">
          <div>
            <h4 className="font-display text-xl">Executive summary</h4>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-rs-muted">
              {a8.executive_summary}
            </p>
          </div>
          <div className="space-y-3">
            {a8.recruiter_perspective.map((q) => (
              <div
                key={q.question}
                className="rounded-lg border border-rs-line p-3"
              >
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <p className="font-semibold capitalize">
                    {q.question.replaceAll("_", " ")}
                  </p>
                  <Badge tone="neutral">{q.kind}</Badge>
                </div>
                <p className="text-sm text-rs-muted">{q.answer}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {tab === "agent2" && !a2 ? <EmptyState title="No ATS findings" body="" /> : null}
      {tab === "agent3" && !a3 ? (
        <EmptyState title="No experience findings" body="" />
      ) : null}
      {tab === "agent4" && !a4 ? (
        <EmptyState title="No job-market findings" body="" />
      ) : null}
      {tab === "agent5" && !a5 ? (
        <EmptyState title="No skills-gap findings" body="" />
      ) : null}
      {tab === "agent6" && !a6 ? (
        <EmptyState title="No consistency findings" body="" />
      ) : null}
      {tab === "agent8" && !a8 ? (
        <EmptyState title="No recruiter report" body="" />
      ) : null}
    </div>
  );
}

function FindingList({
  items,
}: {
  items: Array<{ id: string; title: string; meta?: string }>;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-rs-muted">No findings in this section.</p>;
  }
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="rounded-lg border border-rs-line/80 bg-rs-bg/30 px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-rs-ink">{item.title}</p>
            {item.meta ? <Badge tone="neutral">{item.meta}</Badge> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
