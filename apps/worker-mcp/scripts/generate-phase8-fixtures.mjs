#!/usr/bin/env node
/**
 * Generate Phase 8 synthetic resume fixtures (PDF/DOCX).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import JSZip from "jszip";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "../fixtures/phase8");

function writePdf(file, draw) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 50 });
    const stream = fs.createWriteStream(file);
    doc.pipe(stream);
    draw(doc);
    doc.end();
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

async function writeDocx(file, { header, footer, bodyLines }) {
  const zip = new JSZip();
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyLines
      .map(
        (line) =>
          `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`,
      )
      .join("\n")}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
      <w:footerReference w:type="default" r:id="rId2" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>${escapeXml(header)}</w:t></w:r></w:p>
</w:hdr>`;
  const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>${escapeXml(footer)}</w:t></w:r></w:p>
</w:ftr>`;

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`,
  );
  zip.folder("_rels")?.file(
    ".rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.folder("word")?.folder("_rels")?.file(
    "document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`,
  );
  zip.folder("word")?.file("document.xml", documentXml);
  zip.folder("word")?.file("header1.xml", headerXml);
  zip.folder("word")?.file("footer1.xml", footerXml);
  const buf = await zip.generateAsync({ type: "nodebuffer" });
  fs.writeFileSync(file, buf);
}

function escapeXml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  // (a) clean single-column PDF
  await writePdf(path.join(OUT, "a-clean-single-column.pdf"), (doc) => {
    doc.fontSize(18).text("Alex Clean", { align: "left" });
    doc.fontSize(10).text("alex.clean@example.com | Seattle, WA");
    doc.moveDown();
    doc.fontSize(14).text("Experience");
    doc.fontSize(11).text("Software Engineer — Contoso (2021–Present)");
    doc.list([
      "Shipped REST APIs serving 50k daily users (fact-bound sample).",
      "Collaborated with product on quarterly roadmap delivery.",
    ]);
    doc.moveDown();
    doc.fontSize(14).text("Skills");
    doc.fontSize(11).text("TypeScript, Node.js, PostgreSQL, Cloudflare Workers");
  });

  // (b) ATS-hostile two-column-ish layout (overlapping columns / table-like)
  await writePdf(path.join(OUT, "b-ats-hostile-two-column.pdf"), (doc) => {
    doc.fontSize(16).text("Blair TwoColumn", { continued: false });
    const left = 50;
    const right = 320;
    let y = 100;
    doc.fontSize(10);
    doc.text("LEFT COLUMN\nSkills\n• Java\n• C++\n• Excel macros", left, y, {
      width: 220,
    });
    doc.text(
      "RIGHT COLUMN\nExperience\nAcme Corp 2019-2021\nBuilt internal tools in a text box style layout that breaks many parsers.",
      right,
      y,
      { width: 240 },
    );
    // Fake table grid lines
    doc.rect(40, 90, 530, 200).stroke();
    doc.moveTo(300, 90).lineTo(300, 290).stroke();
  });

  // (c) DOCX with headers/footers
  await writeDocx(path.join(OUT, "c-docx-headers-footers.docx"), {
    header: "CONFIDENTIAL — Casey Header Candidate",
    footer: "Page footer — resume draft — do not distribute",
    bodyLines: [
      "Casey Docx",
      "casey.docx@example.com | Austin, TX",
      "",
      "Professional Experience",
      "Analyst — Northwind (2020–2024)",
      "- Prepared weekly KPI reports for operations leadership.",
      "- Automated spreadsheet reconciliations using Python scripts.",
      "",
      "Education",
      "B.S. Information Systems — State University (2020)",
    ],
  });

  // (d) entry-level graduate
  await writePdf(path.join(OUT, "d-entry-level-graduate.pdf"), (doc) => {
    doc.fontSize(18).text("Dana Graduate");
    doc.fontSize(10).text("dana.grad@example.edu | Boston, MA");
    doc.moveDown();
    doc.fontSize(14).text("Education");
    doc.fontSize(11).text("B.S. Computer Science — Metro University (2025)");
    doc.list(["GPA 3.6", "Capstone: campus course planner web app"]);
    doc.moveDown();
    doc.fontSize(14).text("Internships");
    doc.fontSize(11).text("Software Intern — Startup Labs (Summer 2024)");
    doc.list(["Implemented UI components in React", "Wrote unit tests with Vitest"]);
    doc.moveDown();
    doc.fontSize(14).text("Skills");
    doc.fontSize(11).text("Python, React, SQL, Git");
  });

  // (e) mid-career specialist
  await writePdf(path.join(OUT, "e-mid-career-specialist.pdf"), (doc) => {
    doc.fontSize(18).text("Evan Specialist");
    doc.fontSize(10).text("evan.specialist@example.com | Denver, CO");
    doc.moveDown();
    doc.fontSize(14).text("Experience");
    doc.fontSize(11).text("Senior Data Engineer — Snowflake-adjacent Co (2018–Present)");
    doc.list([
      "Owned ETL pipelines processing 2TB/day.",
      "Reduced pipeline failure rate from 4% to 0.5%.",
      "Mentored 3 junior engineers on data modeling.",
    ]);
    doc.fontSize(11).text("Data Engineer — Analytics LLC (2014–2018)");
    doc.list(["Built dimensional models for finance reporting."]);
    doc.moveDown();
    doc.fontSize(14).text("Skills");
    doc.fontSize(11).text("SQL, dbt, Airflow, Spark, AWS");
  });

  // (f) executive/career-changer with date gaps + unsupported claims
  await writePdf(path.join(OUT, "f-executive-career-changer.pdf"), (doc) => {
    doc.fontSize(18).text("Fran Executive");
    doc.fontSize(10).text("fran.exec@example.com | New York, NY");
    doc.moveDown();
    doc.fontSize(14).text("Experience");
    doc.fontSize(11).text("VP Product — Global Retail (2019–2021)");
    doc.list([
      "Led a 40-person product organization across 3 regions.",
      "Claimed expert-level Kubernetes without project evidence.",
    ]);
    doc.fontSize(11).text("Career break / sabbatical (2021–2023)");
    doc.fontSize(11).text("Independent Advisor (2023–Present)");
    doc.list([
      "Advised early-stage SaaS founders on go-to-market.",
      "Asserted fluency in Mandarin without supporting detail.",
    ]);
    doc.moveDown();
    doc.fontSize(14).text("Skills");
    doc
      .fontSize(11)
      .text(
        "Executive leadership, Kubernetes, Machine Learning research, Mandarin (native-level claim)",
      );
  });

  const manifest = {
    generated_at: new Date().toISOString(),
    fixtures: [
      {
        id: "a",
        file: "a-clean-single-column.pdf",
        mime: "application/pdf",
        persona: "clean_single_column",
      },
      {
        id: "b",
        file: "b-ats-hostile-two-column.pdf",
        mime: "application/pdf",
        persona: "ats_hostile_two_column",
      },
      {
        id: "c",
        file: "c-docx-headers-footers.docx",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        persona: "docx_headers_footers",
      },
      {
        id: "d",
        file: "d-entry-level-graduate.pdf",
        mime: "application/pdf",
        persona: "entry_level_graduate",
      },
      {
        id: "e",
        file: "e-mid-career-specialist.pdf",
        mime: "application/pdf",
        persona: "mid_career_specialist",
      },
      {
        id: "f",
        file: "f-executive-career-changer.pdf",
        mime: "application/pdf",
        persona: "executive_career_changer",
      },
    ],
  };
  fs.writeFileSync(
    path.join(OUT, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
  console.log(`Wrote Phase 8 fixtures to ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
