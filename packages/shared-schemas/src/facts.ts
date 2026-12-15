import { z } from "zod";

/**
 * Immutable fact identifiers extracted from the candidate resume
 * (or later attached to explicit user clarifications).
 * Format: fact_<section>_<n> e.g. fact_employment_3_bullet_1
 */
export const FactIdSchema = z
  .string()
  .min(1)
  .regex(/^fact_[a-z0-9_]+$/i, "fact_id must match fact_<section>_<tokens>");
export type FactId = z.infer<typeof FactIdSchema>;

/** Every analytical claim must cite one or more fact_ids. */
export const EvidenceCitationSchema = z.object({
  fact_ids: z.array(FactIdSchema).min(1),
  note: z.string().optional(),
});
export type EvidenceCitation = z.infer<typeof EvidenceCitationSchema>;

/**
 * Extracted fact vs AI observation separation (Agent 1 mandate).
 */
export const ExtractedFactSchema = z.object({
  fact_id: FactIdSchema,
  kind: z.literal("extracted_fact"),
  section: z.string().min(1),
  text: z.string().min(1),
  source_span: z
    .object({
      page: z.number().int().positive().optional(),
      start_offset: z.number().int().nonnegative().optional(),
      end_offset: z.number().int().nonnegative().optional(),
    })
    .optional(),
});
export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;

export const AiObservationSchema = z.object({
  observation_id: z.string().min(1),
  kind: z.literal("ai_observation"),
  section: z.string().min(1),
  text: z.string().min(1),
  related_fact_ids: z.array(FactIdSchema).default([]),
});
export type AiObservation = z.infer<typeof AiObservationSchema>;
