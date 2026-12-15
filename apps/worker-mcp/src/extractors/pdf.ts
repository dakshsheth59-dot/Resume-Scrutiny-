import {
  extractText,
  extractTextItems,
  getDocumentProxy,
  getMeta,
} from "unpdf";
import type { ExtractedDocumentText } from "./types.js";

/**
 * PDF extractor using unpdf with text items (coordinates / font metadata).
 * Uses a single document proxy so PDF.js does not consume the buffer twice.
 */
export async function extractPdfDocument(
  bytes: Uint8Array,
  filename: string,
): Promise<ExtractedDocumentText> {
  // Detach a copy — PDF.js may transfer the underlying ArrayBuffer.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const pdf = await getDocumentProxy(copy);

  const meta = await getMeta(pdf).catch(() => null);
  const textResult = await extractText(pdf, { mergePages: true });
  const itemsResult = await extractTextItems(pdf).catch(() => null);

  const rawText = textResult.text as string | string[];
  const plain = Array.isArray(rawText) ? rawText.join("\n") : rawText;

  const lines: ExtractedDocumentText["lines"] = [];
  const structural_notes: string[] = [];

  if (itemsResult?.items?.length) {
    itemsResult.items.forEach((pageItems, pageIndex) => {
      for (const item of pageItems) {
        const text = item.str.trim();
        if (!text) continue;
        lines.push({
          text,
          page: pageIndex + 1,
          x: item.x,
          y: item.y,
          font_name: item.fontFamily || undefined,
        });
      }
    });

    const fonts = new Set(
      lines.map((l) => l.font_name).filter((f): f is string => Boolean(f)),
    );
    if (fonts.size > 4) {
      structural_notes.push(
        `Detected ${fonts.size} distinct font families — possible formatting inconsistency.`,
      );
    }

    const byPage = new Map<number, typeof lines>();
    for (const line of lines) {
      const page = line.page ?? 1;
      const bucket = byPage.get(page) ?? [];
      bucket.push(line);
      byPage.set(page, bucket);
    }
    for (const [page, pageLines] of byPage) {
      const xs = pageLines
        .map((l) => l.x)
        .filter((x): x is number => typeof x === "number")
        .sort((a, b) => a - b);
      if (xs.length > 20) {
        const mid = xs[Math.floor(xs.length / 2)]!;
        const left = xs.filter((x) => x < mid - 40).length;
        const right = xs.filter((x) => x > mid + 40).length;
        if (left > 5 && right > 5) {
          structural_notes.push(
            `Page ${page} shows dual X-position clusters — possible multi-column layout (ATS risk).`,
          );
        }
      }
    }
  } else {
    for (const line of plain.split(/\r?\n/)) {
      const text = line.trim();
      if (text) lines.push({ text });
    }
  }

  const pageCount =
    itemsResult?.totalPages ??
    textResult.totalPages ??
    pdf.numPages ??
    (meta as { pages?: number } | null)?.pages;

  return {
    mime_type: "application/pdf",
    filename,
    page_count: pageCount,
    plain_text: plain.trim(),
    structural_notes,
    lines,
  };
}
