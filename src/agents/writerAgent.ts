import { defineAgent } from "../framework/mastra-lite.js";
import { QCDecision } from "../schemas.js";
import { writeDecisionToDocx } from "../tools/writeDocx.js";

export interface WriteResult {
  company: string;
  written: number;
  docPath: string;
}

export function createWriterAgent(docPath: string) {
  return defineAgent<QCDecision, WriteResult>("writer-agent", async (decision, ctx) => {
    const result = await writeDecisionToDocx(docPath, decision);
    ctx.log(
      "WriterAgent",
      `${decision.company} の要約をWordドキュメントに追記しました (採用 ${result.written} 件)`
    );
    return {
      company: decision.company,
      written: result.written,
      docPath: result.docPath
    };
  });
}
