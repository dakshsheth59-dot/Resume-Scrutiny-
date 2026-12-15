import { useMemo, useState } from "react";
import type { Agent3ExperienceResult } from "@resume-scrutiny/shared-schemas";
import { postRewrites } from "../lib/api.js";
import type { ClarificationAnswer } from "../lib/types.js";
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Panel,
  Textarea,
} from "./ui.js";

export function ClarificationQA({
  assessmentId,
  agent3,
  onSaved,
}: {
  assessmentId: string;
  agent3?: Agent3ExperienceResult;
  onSaved?: () => void;
}) {
  const questions = agent3?.clarification_questions ?? [];
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filled = useMemo(
    () =>
      questions
        .map((q) => ({
          question_id: q.question_id,
          target_fact_id: q.target_fact_id,
          clarification_text: (answers[q.question_id] ?? "").trim(),
        }))
        .filter((a) => a.clarification_text.length > 0),
    [answers, questions],
  );

  if (questions.length === 0) {
    return (
      <EmptyState
        title="No clarification questions"
        body="Agent 3 did not flag unquantified bullets for follow-up on this assessment."
      />
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload: ClarificationAnswer[] = filled.map((a) => ({
        target_fact_id: a.target_fact_id,
        clarification_text: a.clarification_text,
        question_id: a.question_id,
      }));
      await postRewrites(assessmentId, {
        all_variants: false,
        variant: "general_professional",
        clarifications: payload,
      });
      setMessage(
        `Saved ${payload.length} clarification(s) and regenerated rewrite proposals.`,
      );
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      {questions.map((q) => (
        <Panel key={q.question_id}>
          <p className="font-semibold text-rs-ink">{q.question}</p>
          <p className="mt-1 text-sm text-rs-muted">{q.rationale}</p>
          <p className="mt-2 font-mono text-xs text-rs-muted">
            Fact {q.target_fact_id}
          </p>
          <div className="mt-3">
            <Field label="Your answer">
              <Textarea
                value={answers[q.question_id] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.question_id]: e.target.value,
                  }))
                }
                placeholder="Add metrics, scope, or context for this bullet…"
                rows={3}
              />
            </Field>
          </div>
        </Panel>
      ))}
      <Button
        onClick={() => void submit()}
        disabled={busy || filled.length === 0}
      >
        {busy ? "Saving…" : `Submit ${filled.length || ""} answer(s)`}
      </Button>
    </div>
  );
}
