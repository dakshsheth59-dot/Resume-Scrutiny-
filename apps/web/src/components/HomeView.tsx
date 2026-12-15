import { useEffect, useState } from "react";
import { deleteAssessment, getHealth, listAssessments } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import type { AssessmentSummary, View } from "../lib/types.js";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Modal,
  Panel,
  SectionTitle,
  Spinner,
} from "./ui.js";

function statusTone(
  status: string,
): "neutral" | "accent" | "ok" | "warn" | "danger" {
  if (status === "completed") return "ok";
  if (status === "running") return "accent";
  if (status === "failed") return "danger";
  if (status === "extracted" || status === "uploaded") return "warn";
  return "neutral";
}

export function HomeView({
  onNavigate,
}: {
  onNavigate: (view: View) => void;
}) {
  const [items, setItems] = useState<AssessmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AssessmentSummary | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [list, health] = await Promise.all([
        listAssessments(),
        getHealth().catch(() => null),
      ]);
      setItems(list);
      setHealthOk(health?.ok ?? false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setHealthOk(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteAssessment(pendingDelete.assessment_id);
      setPendingDelete(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6 fade-in">
      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-rs-accent">
            Resume Scrutiny
          </p>
          <h1 className="font-display text-4xl font-semibold leading-[1.08] text-rs-ink md:text-5xl">
            Multi-agent career intelligence
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-rs-muted md:text-lg">
            Upload a resume, set a target role, and review explainable findings
            across Agents 0–8 — with rewrites, clarification Q&A, and exportable
            reports.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => onNavigate({ name: "new" })}>
              Start new scrutiny
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => void refresh()}
            >
              Refresh library
            </Button>
          </div>
        </div>
        <Panel className="fade-in-delay self-start">
          <p className="text-xs uppercase tracking-[0.14em] text-rs-muted">
            Worker status
          </p>
          <p className="mt-2 font-display text-2xl">
            {healthOk == null
              ? "Checking…"
              : healthOk
                ? "API reachable"
                : "API offline"}
          </p>
          <p className="mt-2 text-sm text-rs-muted">
            Local auth uses the <code className="text-rs-accent">X-User-Id</code>{" "}
            header. Start the worker on port 8787 before launching a run.
          </p>
        </Panel>
      </section>

      <Panel>
        <SectionTitle
          eyebrow="Library"
          title="Previous assessments"
          description="Browse, reopen, or permanently delete past scrutiny runs."
        />
        {error ? <Alert tone="error">{error}</Alert> : null}
        {loading ? (
          <Spinner label="Loading assessments…" />
        ) : items.length === 0 ? (
          <EmptyState
            title="No assessments yet"
            body="Upload a PDF or DOCX resume to create your first scrutiny run."
            action={
              <Button onClick={() => onNavigate({ name: "new" })}>
                New scrutiny
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-rs-line/70">
            {items.map((item) => (
              <li
                key={item.assessment_id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-rs-ink">
                      {item.target_job_title || "Untitled target"}
                    </p>
                    <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-rs-muted">
                    {item.target_company || "No company"} ·{" "}
                    {formatDate(item.created_at)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-rs-muted/80">
                    {item.assessment_id}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      onNavigate({
                        name: "assessment",
                        assessmentId: item.assessment_id,
                      })
                    }
                  >
                    Open
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setPendingDelete(item)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Modal
        open={Boolean(pendingDelete)}
        title="Permanently delete assessment?"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setPendingDelete(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete forever"}
            </Button>
          </>
        }
      >
        <p>
          This removes D1 records and R2 objects for{" "}
          <strong className="text-rs-ink">
            {pendingDelete?.target_job_title || pendingDelete?.assessment_id}
          </strong>
          . This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
