import { promises as fs } from "fs";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { extractRawText } from "mammoth";
import { QCDecision, Summary } from "../schemas.js";

async function readExistingParagraphs(docPath: string): Promise<Paragraph[]> {
  try {
    await fs.access(docPath);
  } catch {
    return [];
  }

  const buffer = await fs.readFile(docPath);
  const { value } = await extractRawText({ buffer });
  const lines = value.split(/\r?\n/);
  const paragraphs: Paragraph[] = [];

  for (const line of lines) {
    if (line.trim().length === 0) {
      paragraphs.push(new Paragraph({ text: "" }));
    } else {
      paragraphs.push(new Paragraph(line));
    }
  }

  return paragraphs;
}

function summaryToParagraphs(summary: Summary): Paragraph[] {
  const titleLine = new Paragraph({
    children: [
      new TextRun({ text: summary.title, bold: true }),
      new TextRun({ text: " " }),
      new TextRun({ text: `(${summary.url})`, style: "Hyperlink" })
    ]
  });

  const published = summary.publishedAt ?? "N/A";
  const metaLine = new Paragraph(
    `Published: ${published} | fit: ${summary.fitScore.toFixed(2)} | length: ${summary.wordCount}`
  );

  const bulletParagraphs = summary.bullets.map(
    (bullet) =>
      new Paragraph({
        text: bullet,
        bullet: { level: 0 }
      })
  );

  return [titleLine, metaLine, ...bulletParagraphs, new Paragraph({ text: "" })];
}

function decisionToParagraphs(decision: QCDecision): Paragraph[] {
  const heading = new Paragraph({
    text: decision.company,
    heading: HeadingLevel.HEADING_1
  });

  const body: Paragraph[] = [];
  if (decision.accepted.length === 0) {
    body.push(new Paragraph("採用された要約はありませんでした。"));
  } else {
    for (const summary of decision.accepted) {
      body.push(...summaryToParagraphs(summary));
    }
  }

  return [heading, new Paragraph({ text: "" }), ...body];
}

export async function writeDecisionToDocx(
  docPath: string,
  decision: QCDecision
): Promise<{ written: number; docPath: string }> {
  const baseParagraphs = await readExistingParagraphs(docPath);
  const decisionParagraphs = decisionToParagraphs(decision);

  const document = new Document({
    sections: [
      {
        properties: {},
        children: [...baseParagraphs, ...decisionParagraphs]
      }
    ]
  });

  const buffer = await Packer.toBuffer(document);
  await fs.writeFile(docPath, buffer);

  return { written: decision.accepted.length, docPath };
}
