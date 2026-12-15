import { useCallback, useEffect, useMemo, useState } from "react";
import type { AgentConflict } from "@resume-scrutiny/shared-schemas";
import {
  deleteAssessment,
  getAssessmentDetail,
  normalizeProposals,
  runCore,
  startWorkflow,
} from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import type {
  AssessmentDetail,
  AssessmentTab,
  View,
} from "../lib/types.js";
import { AgentFindings } from "./AgentFindings.js";
import { AgentProgress } from "./AgentProgress.js";
import { ClarificationQA } from "./ClarificationQA.js";
import { ExportPanel } from "./ExportPanel.js";
import { RewriteDiffs } from "./RewriteDiffs.js";
import { ScoreBreakdown } from "./ScoreBreakdown.js";
import {
  Alert,
  Badge,
  Button,
  Modal,
  Panel,
  SectionTitle,
  Spinner,
  Tabs,
} from "./ui.js";

const TABS: Array<{ id: AssessmentTab; label: string }> = [
  { id: "progress", label: "Progress" },
  { id: "scores", label: "Scores" },
  { id: "findings", label: "Findings" },
  { id: "clarifications", label: "Clarifications" },
  { id: "rewrites", label: "Rewrites" },
  { id: "exports", label: "Exports" },
];

export function AssessmentDetailView({
  assessmentId,
  initialTab = "progress",
  onNavigate,
}: {
  assessmentId: string;
  initialTab?: AssessmentTab;
  onNavigate: (view: View) => void;
}) {
  const [detail, setDetail] = useState<AssessmentDetail | null>(null);
  const [tab, setTab] = useState<AssessmentTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [localConflicts, setLocalConflicts] = useState<AgentConflict[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAssessmentDetail(assessmentId);
      setDetail(data);
      const conflictPayload = data.agents?.agent_0_orchestrator?.conflicts;
      if (conflictPayload?.length) setLocalConflicts(conflictPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [assessmentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const proposals = useMemo(
    () =>
      normalizeProposals(
        detail?.rewrite_proposals,
        detail?.agents?.agent_7_rewriter,
      ),
    [detail],
  );

  const conflicts = useMemo(() => {
    const fromAgents = detail?.agents?.agent_0_orchestrator?.conflicts ?? [];
    return fromAgents.length ? fromAgents : localConflicts;
  }, [detail, localConflicts]);

  async function launchCore() {
    setRunning(true);
    setError(null);
    setMessage(null);
    try {
      const result = await runCore(assessmentId, detail?.targets);
      setLocalConflicts(result.conflicts ?? []);
      setMessage(
        `Core run finished${result.duration_ms ? ` in ${result.duration_ms}ms` : ""}.`,
      );
      await load();
      setTab("scores");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  async function launchWorkflow() {
    setRunning(true);
    setError(null);
    setMessage(null);
    try {
      const { instance_id } = await startWorkflow(assessmentId);
      setMessage(`Workflow started: ${instance_id}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  async function onDelete() {
    setDeleting(true);
    try {
      await deleteAssessment(assessmentId);
      onNavigate({ name: "home" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  if (loading && !detail) {
    return (
      <div className="py-16">
        <Spinner label="Loading assessment…" />
      </div>
    );
  }

  if (!detail) {
    return (
      <Alert tone="error">
        {error ?? "Assessment not found."}{" "}
        <button
          type="button"
          className="underline"
          onClick={() => onNavigate({ name: "home" })}
        >
          Back to library
        </button>
      </Alert>
    );
  }

  const assessment = detail.assessment;

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <SectionTitle
            eyebrow="Assessment"
            title={
              String(assessment.target_job_title || "Untitled target role")
            }
            description={`${assessment.target_company || "No company"} · created ${formatDate(assessment.created_at as string | undefined)}`}
          />
          <div className="mt-[-0.75rem] flex flex-wrap items-center gap-2">
            <Badge tone="accent">{String(assessment.status)}</Badge>
            <span className="font-mono text-xs text-rs-muted">
              {assessmentId}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => onNavigate({ name: "home" })}
          >
            Library
          </Button>
          <Button onClick={() => void launchCore()} disabled={running}>
            {running ? "Running…" : "Re-run core"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void launchWorkflow()}
            disabled={running}
          >
            Start workflow
          </Button>
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      <Tabs
        items={TABS}
        value={tab}
        onChange={(id) => setTab(id as AssessmentTab)}
      />

      {tab === "progress" ? (
        <AgentProgress
          executions={detail.agent_executions ?? []}
          conflicts={conflicts}
          running={running || assessment.status === "running"}
        />
      ) : null}

      {tab === "scores" ? <ScoreBreakdown scores={detail.scores} /> : null}

      {tab === "findings" ? <AgentFindings agents={detail.agents} /> : null}

      {tab === "clarifications" ? (
        <ClarificationQA
          assessmentId={assessmentId}
          agent3={detail.agents?.agent_3_experience}
          onSaved={() => void load()}
        />
      ) : null}

      {tab === "rewrites" ? (
        <RewriteDiffs
          assessmentId={assessmentId}
          proposals={proposals}
          onChanged={() => void load()}
        />
      ) : null}

      {tab === "exports" ? (
        <ExportPanel
          assessmentId={assessmentId}
          artifacts={detail.artifacts ?? []}
          proposals={proposals}
        />
      ) : null}

      {detail.extracted_resume?.contact?.full_name ? (
        <Panel>
          <p className="text-xs uppercase tracking-[0.14em] text-rs-muted">
            Extracted candidate
          </p>
          <p className="mt-1 font-display text-xl">
            {detail.extracted_resume.contact.full_name}
          </p>
          <p className="text-sm text-rs-muted">
            {detail.extracted_resume.contact.email ||
              detail.extracted_resume.document.source_filename}
          </p>
        </Panel>
      ) : null}

      <Modal
        open={confirmDelete}
        title="Permanently delete this assessment?"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button
              variant="ghost"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={() => void onDelete()}
            >
              {deleting ? "Deleting…" : "Delete forever"}
            </Button>
          </>
        }
      >
        <p>
          Removes all related executions, rewrite proposals, and R2 artifacts
          for this assessment. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
