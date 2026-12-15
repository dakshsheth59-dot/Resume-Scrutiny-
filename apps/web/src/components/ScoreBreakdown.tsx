import type { AssessmentScoreResult } from "@resume-scrutiny/shared-schemas";
import { formatScore } from "../lib/format.js";
import { SCORE_CATEGORY_LABELS } from "../lib/types.js";
import { Badge, EmptyState, Panel } from "./ui.js";

const FALLBACK_SCORE_DISCLAIMER =
  "Scores are diagnostic indicators of resume evidence quality and role alignment signals. They are not hiring probabilities, offer predictions, or proprietary ATS vendor scores.";

export function ScoreBreakdown({
  scores,
}: {
  scores?: AssessmentScoreResult | null;
}) {
  if (!scores) {
    return (
      <EmptyState
        title="No scores yet"
        body="Launch or re-run core analysis to compute the weighted diagnostic score breakdown."
      />
    );
  }

  const overall =
    typeof scores.overall === "number"
      ? Math.round(scores.overall)
      : scores.overall;

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-rs-muted">
              Overall diagnostic score
            </p>
            <p className="font-display text-5xl font-semibold text-rs-ink">
              {formatScore(overall)}
              {typeof overall === "number" ? (
                <span className="text-2xl text-rs-muted">/100</span>
              ) : null}
            </p>
          </div>
          <Badge tone="accent">Confidence: {scores.confidence}</Badge>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-rs-muted">
          {scores.disclaimer || FALLBACK_SCORE_DISCLAIMER}
        </p>
        {scores.limitations?.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-rs-muted">
            {scores.limitations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <div className="grid gap-3 md:grid-cols-2">
        {scores.categories.map((cat) => {
          const numeric = typeof cat.value === "number" ? cat.value : null;
          const label =
            SCORE_CATEGORY_LABELS[cat.category] ?? cat.category.replaceAll("_", " ");
          return (
            <div
              key={cat.category}
              className="rounded-xl border border-rs-line bg-rs-bg/35 p-4"
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <p className="font-semibold capitalize text-rs-ink">{label}</p>
                <p className="font-display text-xl text-rs-accent">
                  {formatScore(cat.value)}
                </p>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-rs-bg">
                <div
                  className="h-full rounded-full bg-rs-accent"
                  style={{ width: `${numeric ?? 0}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-rs-muted">
                Weight {cat.weight}% · contribution{" "}
                {formatScore(cat.weighted_contribution)}
              </p>
              {cat.improvement_opportunities?.length ? (
                <ul className="mt-2 space-y-1 text-sm text-rs-muted">
                  {cat.improvement_opportunities.slice(0, 3).map((tip) => (
                    <li key={tip}>· {tip}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
