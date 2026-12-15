import { extractDocxDocument } from "./docx.js";
import { extractPdfDocument } from "./pdf.js";
import type { ExtractedDocumentText } from "./types.js";

export type { ExtractedDocumentText };

export async function extractResumeDocument(input: {
  bytes: Uint8Array;
  filename: string;
  mime_type: string;
}): Promise<ExtractedDocumentText> {
  if (input.mime_type === "application/pdf") {
    return extractPdfDocument(input.bytes, input.filename);
  }
  if (
    input.mime_type ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return extractDocxDocument(input.bytes, input.filename);
  }
  throw new Error(`Unsupported mime type for extraction: ${input.mime_type}`);
}
