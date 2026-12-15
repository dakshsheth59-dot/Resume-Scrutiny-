export interface ExtractedDocumentText {
  mime_type: string;
  filename: string;
  page_count?: number;
  plain_text: string;
  /** Optional layout hints for Agent 1 observations. */
  structural_notes: string[];
  /** Raw line items with optional coordinates (PDF). */
  lines: Array<{
    text: string;
    page?: number;
    x?: number;
    y?: number;
    font_name?: string;
  }>;
}
