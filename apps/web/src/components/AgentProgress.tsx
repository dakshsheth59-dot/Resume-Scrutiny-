import type { AgentConflict } from "@resume-scrutiny/shared-schemas";
import type { AgentExecution } from "../lib/types.js";
import { AGENT_META } from "../lib/types.js";
import { Badge, Panel } from "./ui.js";
import { cn } from "../lib/format.js";

function latestByAgent(
  executions: AgentExecution[],
): Record<string, AgentExecution> {
  const map: Record<string, AgentExecution> = {};
  for (const exec of executions) {
    const prev = map[exec.agent_id];
    if (!prev) {
      map[exec.agent_id] = exec;
      continue;
    }
    const prevTime = prev.created_at ? Date.parse(prev.created_at) : 0;
    const nextTime = exec.created_at ? Date.parse(exec.created_at) : 0;
    if (nextTime >= prevTime) map[exec.agent_id] = exec;
  }
  return map;
}

function toneForStatus(
  status?: string,
): "neutral" | "accent" | "ok" | "warn" | "danger" {
  if (!status) return "neutral";
  if (status === "completed") return "ok";
  if (status === "running" || status === "pending") return "accent";
  if (status === "conflict_detected") return "warn";
  if (status === "failed") return "danger";
  return "neutral";
}

export function AgentProgress({
  executions,
  conflicts,
  running,
}: {
  executions: AgentExecution[];
  conflicts?: AgentConflict[];
  running?: boolean;
}) {
  const byAgent = latestByAgent(executions);
  const completed = AGENT_META.filter((a) => {
    const s = byAgent[a.id]?.status;
    return s === "completed" || s === "conflict_detected";
  }).length;
  const pct = Math.round((completed / AGENT_META.length) * 100);

  return (
    <div className="space-y-4">
      <Panel>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-rs-muted">
              Live progress
            </p>
            <p className="font-display text-2xl">
              {completed}/{AGENT_META.length} agents
            </p>
          </div>
          {running ? (
            <Badge tone="accent">
              <span className="pulse-soft">Running</span>
            </Badge>
          ) : (
            <Badge tone={pct === 100 ? "ok" : "neutral"}>{pct}%</Badge>
          )}
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-rs-bg/70">
          <div
            className={cn(
              "h-full rounded-full bg-rs-accent transition-all duration-500",
              running && pct < 100 ? "progress-shimmer" : "",
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      </Panel>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {AGENT_META.map((agent) => {
          const exec = byAgent[agent.id];
          const status = exec?.status ?? (running ? "pending" : "idle");
          return (
            <div
              key={agent.id}
              className="rounded-xl border border-rs-line bg-rs-bg/35 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-rs-muted">Agent {agent.number}</p>
                  <p className="font-semibold text-rs-ink">{agent.label}</p>
                </div>
                <Badge tone={toneForStatus(status)}>{status}</Badge>
              </div>
              <p className="mt-2 text-xs text-rs-muted">Stage {agent.stage}</p>
            </div>
          );
        })}
      </div>

      {conflicts && conflicts.length > 0 ? (
        <Panel>
          <p className="mb-2 text-xs uppercase tracking-[0.14em] text-rs-warn">
            Conflict flags
          </p>
          <ul className="space-y-3">
            {conflicts.map((c) => (
              <li
                key={c.conflict_id}
                className="rounded-lg border border-rs-warn/30 bg-rs-warn/10 p-3"
              >
                <p className="font-semibold text-rs-ink">{c.topic}</p>
                <p className="mt-1 text-sm text-rs-muted">{c.summary}</p>
                <p className="mt-2 text-xs text-rs-muted">
                  Agents: {c.agents_involved.join(", ")}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
