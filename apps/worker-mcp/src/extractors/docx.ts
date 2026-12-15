import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import type { ExtractedDocumentText } from "./types.js";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: true,
});

function collectTextNodes(node: unknown, out: string[]): void {
  if (node == null) return;
  if (typeof node === "string" || typeof node === "number") {
    const t = String(node).trim();
    if (t) out.push(t);
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectTextNodes(child, out);
    return;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    // Word text runs live under `t`
    if ("t" in obj) {
      collectTextNodes(obj.t, out);
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key === "t") continue;
      // Prefer paragraph / table cell structure
      if (
        key === "p" ||
        key === "tbl" ||
        key === "tr" ||
        key === "tc" ||
        key === "r" ||
        key === "sdt" ||
        key === "sdtContent" ||
        key === "body" ||
        key === "hdr" ||
        key === "ftr" ||
        key === "document"
      ) {
        collectTextNodes(value, out);
      } else if (key === "pStyle" || key.startsWith("@_")) {
        continue;
      } else {
        collectTextNodes(value, out);
      }
    }
  }
}

function paragraphsFromDocXml(xml: string): string[] {
  const parsed = parser.parse(xml);
  const texts: string[] = [];
  collectTextNodes(parsed, texts);
  // Reconstruct rough lines: join consecutive short runs already collected sequentially.
  return texts;
}

async function readZipText(
  zip: JSZip,
  path: string,
): Promise<string | null> {
  const file = zip.file(path);
  if (!file) return null;
  return file.async("text");
}

/**
 * DOCX extractor via jszip + fast-xml-parser (body, tables, headers, footers).
 */
export async function extractDocxDocument(
  bytes: Uint8Array,
  filename: string,
): Promise<ExtractedDocumentText> {
  const zip = await JSZip.loadAsync(bytes);
  const structural_notes: string[] = [];
  const lines: ExtractedDocumentText["lines"] = [];

  const documentXml = await readZipText(zip, "word/document.xml");
  if (!documentXml) {
    throw new Error("Invalid DOCX: missing word/document.xml");
  }

  const bodyTexts = paragraphsFromDocXml(documentXml);
  for (const text of bodyTexts) {
    lines.push({ text });
  }

  // Headers / footers
  const headerFooterFiles = Object.keys(zip.files).filter(
    (p) =>
      /^word\/header\d*\.xml$/i.test(p) || /^word\/footer\d*\.xml$/i.test(p),
  );
  if (headerFooterFiles.length > 0) {
    structural_notes.push(
      `DOCX contains ${headerFooterFiles.length} header/footer part(s); contact info in headers may be missed by some ATS parsers.`,
    );
  }
  for (const path of headerFooterFiles) {
    const xml = await readZipText(zip, path);
    if (!xml) continue;
    const texts = paragraphsFromDocXml(xml);
    for (const text of texts) {
      lines.push({ text });
    }
  }

  // Tables noted if document has tbl
  if (documentXml.includes("<w:tbl") || documentXml.includes("<tbl")) {
    structural_notes.push(
      "DOCX contains table markup — tabular layouts can reduce ATS parsability.",
    );
  }

  const plain_text = lines.map((l) => l.text).join("\n").trim();

  return {
    mime_type:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    filename,
    plain_text,
    structural_notes,
    lines,
  };
}
