import { useState, type FormEvent } from "react";
import {
  extractResume,
  runCore,
  uploadResume,
} from "../lib/api.js";
import {
  ACCEPTED_RESUME_EXTENSIONS,
  ACCEPTED_RESUME_TYPES,
  MAX_RESUME_BYTES,
} from "../lib/config.js";
import { fileToBase64, formatBytes } from "../lib/format.js";
import type { TargetFormValues, View } from "../lib/types.js";
import { SENIORITY_OPTIONS } from "../lib/types.js";
import {
  Alert,
  Button,
  Field,
  Input,
  Panel,
  SectionTitle,
  Select,
  Textarea,
} from "./ui.js";

const emptyTargets: TargetFormValues = {
  target_job_title: "",
  target_company: "",
  target_industry: "",
  country: "",
  city: "",
  seniority: "",
  salary_min: "",
  salary_max: "",
  salary_currency: "USD",
  job_description_text: "",
};

export function NewAssessmentView({
  onNavigate,
}: {
  onNavigate: (view: View) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [targets, setTargets] = useState<TargetFormValues>(emptyTargets);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof TargetFormValues>(
    key: K,
    value: TargetFormValues[K],
  ) {
    setTargets((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!file) {
      setError("Choose a PDF or DOCX resume (max 10 MB).");
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setError(`File exceeds ${formatBytes(MAX_RESUME_BYTES)}.`);
      return;
    }
    if (
      !ACCEPTED_RESUME_TYPES.includes(
        file.type as (typeof ACCEPTED_RESUME_TYPES)[number],
      ) &&
      !/\.(pdf|docx)$/i.test(file.name)
    ) {
      setError("Only PDF and DOCX files are supported.");
      return;
    }
    if (!targets.target_job_title.trim()) {
      setError("Target job title is required.");
      return;
    }

    setBusy(true);
    try {
      setStep("Uploading resume…");
      const mime =
        file.type ||
        (file.name.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      const content_base64 = await fileToBase64(file);
      const salaryMin = targets.salary_min
        ? Number(targets.salary_min)
        : undefined;
      const salaryMax = targets.salary_max
        ? Number(targets.salary_max)
        : undefined;

      const uploaded = await uploadResume({
        filename: file.name,
        mime_type: mime,
        content_base64,
        job_description_text: targets.job_description_text.trim() || undefined,
        target_job_title: targets.target_job_title.trim(),
        target_company: targets.target_company.trim() || undefined,
        target_industry: targets.target_industry.trim() || undefined,
        country: targets.country.trim() || undefined,
        city: targets.city.trim() || undefined,
        seniority: targets.seniority || undefined,
        salary_min: Number.isFinite(salaryMin) ? salaryMin : undefined,
        salary_max: Number.isFinite(salaryMax) ? salaryMax : undefined,
        salary_currency: targets.salary_currency || "USD",
      });

      setStep("Extracting resume (Agent 1)…");
      await extractResume(uploaded.assessment_id);

      setStep("Launching core scrutiny (Agents 2–8)…");
      await runCore(uploaded.assessment_id, [
        {
          target_job_title: targets.target_job_title.trim(),
          target_company: targets.target_company.trim() || undefined,
          target_industry: targets.target_industry.trim() || undefined,
          country: targets.country.trim() || undefined,
          city: targets.city.trim() || undefined,
          seniority: targets.seniority || undefined,
          salary_range:
            salaryMin != null || salaryMax != null
              ? {
                  min: salaryMin,
                  max: salaryMax,
                  currency: targets.salary_currency || "USD",
                }
              : undefined,
          job_description_text:
            targets.job_description_text.trim() || undefined,
        },
      ]);

      onNavigate({
        name: "assessment",
        assessmentId: uploaded.assessment_id,
        tab: "progress",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  return (
    <form className="space-y-6 fade-in" onSubmit={(e) => void onSubmit(e)}>
      <SectionTitle
        eyebrow="New scrutiny"
        title="Upload & target role"
        description="Provide a resume (PDF/DOCX, max 10 MB), optional job description, and the role you are targeting."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {step ? <Alert tone="info">{step}</Alert> : null}

      <Panel>
        <h3 className="mb-4 font-display text-xl">Resume file</h3>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-rs-accent/40 bg-rs-accent-soft/40 px-4 py-10 text-center transition hover:border-rs-accent">
          <span className="font-semibold text-rs-ink">
            {file ? file.name : "Drop or choose PDF / DOCX"}
          </span>
          <span className="mt-2 text-sm text-rs-muted">
            {file
              ? formatBytes(file.size)
              : `Up to ${formatBytes(MAX_RESUME_BYTES)}`}
          </span>
          <input
            type="file"
            accept={ACCEPTED_RESUME_EXTENSIONS}
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
      </Panel>

      <Panel>
        <h3 className="mb-4 font-display text-xl">Target inputs</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Job title" hint="required">
            <Input
              required
              value={targets.target_job_title}
              onChange={(e) => update("target_job_title", e.target.value)}
              placeholder="e.g. Product Manager"
            />
          </Field>
          <Field label="Company">
            <Input
              value={targets.target_company}
              onChange={(e) => update("target_company", e.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Industry">
            <Input
              value={targets.target_industry}
              onChange={(e) => update("target_industry", e.target.value)}
              placeholder="e.g. Fintech"
            />
          </Field>
          <Field label="Experience level">
            <Select
              value={targets.seniority}
              onChange={(e) => update("seniority", e.target.value)}
            >
              {SENIORITY_OPTIONS.map((opt) => (
                <option key={opt.value || "none"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Country">
            <Input
              value={targets.country}
              onChange={(e) => update("country", e.target.value)}
              placeholder="e.g. US"
            />
          </Field>
          <Field label="City">
            <Input
              value={targets.city}
              onChange={(e) => update("city", e.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Salary min">
            <Input
              type="number"
              min={0}
              value={targets.salary_min}
              onChange={(e) => update("salary_min", e.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Salary max">
            <Input
              type="number"
              min={0}
              value={targets.salary_max}
              onChange={(e) => update("salary_max", e.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Currency">
            <Input
              value={targets.salary_currency}
              onChange={(e) => update("salary_currency", e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Job description" hint="optional">
            <Textarea
              value={targets.job_description_text}
              onChange={(e) => update("job_description_text", e.target.value)}
              placeholder="Paste JD text to sharpen role alignment and keyword analysis."
              rows={6}
            />
          </Field>
        </div>
      </Panel>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "Running scrutiny…" : "Launch scrutiny"}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="ghost"
          disabled={busy}
          onClick={() => onNavigate({ name: "home" })}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
