import { useMemo, useState } from "react";
import type { ApprovalStatus } from "@resume-scrutiny/shared-schemas";
import { postRewrites } from "../lib/api.js";
import { VARIANT_LABELS, type RewriteProposal } from "../lib/types.js";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Panel,
  Select,
} from "./ui.js";

export function RewriteDiffs({
  assessmentId,
  proposals,
  onChanged,
}: {
  assessmentId: string;
  proposals: RewriteProposal[];
  onChanged?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    proposals[0]?.proposal_id ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const selected = useMemo(() => {
    if (!proposals.length) return null;
    return (
      proposals.find((p) => p.proposal_id === selectedId) ?? proposals[0] ?? null
    );
  }, [proposals, selectedId]);

  async function generateAll() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await postRewrites(assessmentId, { all_variants: true });
      setMessage("Generated rewrite variants.");
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function setApproval(diffId: string, approval_status: ApprovalStatus) {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await postRewrites(assessmentId, {
        proposal_id: selected.proposal_id,
        diff_id: diffId,
        approval_status,
      });
      setMessage(`Marked diff as ${approval_status}.`);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (proposals.length === 0) {
    return (
      <EmptyState
        title="No rewrite proposals"
        body="Generate Agent 7 rewrite variants to review side-by-side diffs."
        action={
          <Button onClick={() => void generateAll()} disabled={busy}>
            {busy ? "Generating…" : "Generate rewrite variants"}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[14rem] flex-1">
          <label className="mb-1.5 block text-sm text-rs-muted">Variant</label>
          <Select
            value={selected?.proposal_id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {proposals.map((p) => (
              <option key={p.proposal_id} value={p.proposal_id}>
                {VARIANT_LABELS[String(p.variant)] ?? p.variant}
              </option>
            ))}
          </Select>
        </div>
        <Button variant="secondary" onClick={() => void generateAll()} disabled={busy}>
          Regenerate all
        </Button>
      </div>

      <div className="space-y-4">
        {selected?.diffs.map((diff) => {
          const blocked = !diff.metric_verification_check.passed;
          return (
            <Panel key={diff.diff_id} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">{diff.section}</Badge>
                <Badge
                  tone={
                    diff.approval_status === "approved"
                      ? "ok"
                      : diff.approval_status === "rejected"
                        ? "danger"
                        : "neutral"
                  }
                >
                  {diff.approval_status}
                </Badge>
                {blocked ? (
                  <Badge tone="warn">Metric check failed</Badge>
                ) : null}
              </div>
              <p className="text-sm text-rs-muted">{diff.rationale}</p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-rs-line/80 bg-rs-bg/40 p-3">
                  <p className="mb-2 text-xs uppercase tracking-wide text-rs-muted">
                    Original
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-rs-ink">
                    {diff.original_text || "—"}
                  </p>
                </div>
                <div className="rounded-lg border border-rs-accent/30 bg-rs-accent-soft/40 p-3">
                  <p className="mb-2 text-xs uppercase tracking-wide text-rs-accent">
                    Proposed
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-rs-ink">
                    {diff.proposed_text}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={busy || blocked}
                  onClick={() => void setApproval(diff.diff_id, "approved")}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void setApproval(diff.diff_id, "rejected")}
                >
                  Reject
                </Button>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
