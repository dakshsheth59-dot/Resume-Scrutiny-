import { useState } from "react";
import {
  downloadArtifact,
  exportResumeVariant,
  generateReport,
  listArtifacts,
} from "../lib/api.js";
import { downloadTextFile, formatBytes, formatDate } from "../lib/format.js";
import type { ReportArtifact, RewriteProposal } from "../lib/types.js";
import { VARIANT_LABELS } from "../lib/types.js";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Panel,
  Select,
} from "./ui.js";

export function ExportPanel({
  assessmentId,
  artifacts: initialArtifacts,
  proposals,
}: {
  assessmentId: string;
  artifacts: ReportArtifact[];
  proposals: RewriteProposal[];
}) {
  const [artifacts, setArtifacts] = useState(initialArtifacts);
  const [proposalId, setProposalId] = useState(proposals[0]?.proposal_id ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshArtifacts() {
    const next = await listArtifacts(assessmentId);
    setArtifacts(next);
  }

  async function makeReport(kind: "excel" | "pdf") {
    setBusy(kind);
    setError(null);
    setMessage(null);
    try {
      await generateReport(assessmentId, kind);
      await refreshArtifacts();
      setMessage(
        kind === "excel"
          ? "12-sheet Excel report generated."
          : "17-section PDF report generated.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function exportVariant(format: "markdown" | "docx" | "pdf") {
    setBusy(`export-${format}`);
    setError(null);
    setMessage(null);
    try {
      const result = await exportResumeVariant(
        assessmentId,
        format,
        proposalId || undefined,
      );
      if (result.content) {
        const ext =
          format === "markdown" ? "md" : format === "docx" ? "docx.txt" : "pdf.txt";
        downloadTextFile(
          `resume_${assessmentId}.${ext}`,
          result.content,
          result.mime_type ?? "text/plain",
        );
      }
      setMessage(
        result.note ??
          `Exported ${format} stub for approved rewrite content.`,
      );
      await refreshArtifacts().catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function onDownload(artifact: ReportArtifact) {
    setBusy(artifact.artifact_id);
    setError(null);
    try {
      const filename =
        artifact.r2_key.split("/").pop() ??
        `${artifact.kind}-${artifact.artifact_id}`;
      await downloadArtifact(assessmentId, artifact.artifact_id, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      <Panel>
        <h3 className="font-display text-xl">Assessment reports</h3>
        <p className="mt-1 text-sm text-rs-muted">
          Generate the 12-sheet Excel workbook and 17-section PDF via the
          report service.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            onClick={() => void makeReport("excel")}
            disabled={busy !== null}
          >
            {busy === "excel" ? "Generating…" : "Generate Excel"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void makeReport("pdf")}
            disabled={busy !== null}
          >
            {busy === "pdf" ? "Generating…" : "Generate PDF"}
          </Button>
        </div>
      </Panel>

      <Panel>
        <h3 className="font-display text-xl">Revised resume exports</h3>
        <p className="mt-1 text-sm text-rs-muted">
          Download Markdown / DOCX / PDF stubs built from approved rewrite
          diffs.
        </p>
        {proposals.length > 0 ? (
          <div className="mt-3 max-w-sm">
            <Select
              value={proposalId}
              onChange={(e) => setProposalId(e.target.value)}
            >
              {proposals.map((p) => (
                <option key={p.proposal_id} value={p.proposal_id}>
                  {VARIANT_LABELS[String(p.variant)] ?? p.variant}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {(["markdown", "docx", "pdf"] as const).map((format) => (
            <Button
              key={format}
              variant="secondary"
              disabled={busy !== null}
              onClick={() => void exportVariant(format)}
            >
              {busy === `export-${format}`
                ? "Exporting…"
                : `Export ${format.toUpperCase()}`}
            </Button>
          ))}
        </div>
      </Panel>

      <Panel>
        <h3 className="mb-3 font-display text-xl">Artifacts</h3>
        {artifacts.length === 0 ? (
          <EmptyState
            title="No artifacts yet"
            body="Generate a report or export a revised resume to populate downloads."
          />
        ) : (
          <ul className="divide-y divide-rs-line/70">
            {artifacts.map((artifact) => (
              <li
                key={artifact.artifact_id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold capitalize">{artifact.kind}</p>
                    <Badge tone="neutral">{artifact.mime_type}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-rs-muted">
                    {formatDate(artifact.created_at)}
                    {artifact.byte_size != null
                      ? ` · ${formatBytes(artifact.byte_size)}`
                      : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => void onDownload(artifact)}
                >
                  {busy === artifact.artifact_id ? "Downloading…" : "Download"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
