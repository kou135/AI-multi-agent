import { LocalBus } from "../framework/mastra-lite.js";
import {
  Axis,
  PolicyConfig,
  QCDecision,
  Summary,
  ResearchRequest,
  ResearchRequestSchema
} from "../schemas.js";
import { axisReaderAgent } from "./axisReader.js";
import { researchAgent } from "./researchAgent.js";
import { policyCheckAgent, PolicyCheckInput } from "./policyCheckAgent.js";
import { createWriterAgent, WriteResult } from "./writerAgent.js";

export type Events = {
  "axis.ready": { axis: Axis; companies: string[]; recencyDays: number; limit: number };
  "research.request": ResearchRequest;
  "research.result": { company: string; summaries: Summary[] };
  "qc.request": PolicyCheckInput;
  "qc.result": QCDecision;
  "write.request": QCDecision;
  "write.result": WriteResult;
};

export interface OrchestratorParams {
  docPath: string;
  companies: string[];
  limit: number;
  recencyDays: number;
}

export function decideQueries(company: string, axis: Axis): string[] {
  const keywords = (axis.keywords ?? []).slice(0, 2).join(" ");
  const query = `${company} news ${keywords}`.trim();
  return [query];
}

export function decidePolicy(recencyDays: number): PolicyConfig {
  return {
    maxChars: 200,
    maxBullets: 5,
    minFitScore: 0.45,
    recencyDays,
    language: "ja"
  };
}

export async function runOrchestrator(params: OrchestratorParams) {
  const bus = new LocalBus<Events>();
  const ctx = {
    log: (...args: unknown[]) => console.log("[MastraLite]", ...args)
  };

  const writerAgent = createWriterAgent(params.docPath);

  const axisReady = await axisReaderAgent.run(
    {
      docPath: params.docPath,
      companies: params.companies,
      limit: params.limit,
      recencyDays: params.recencyDays
    },
    ctx
  );

  await bus.emit("axis.ready", axisReady);

  const results: WriteResult[] = [];

  for (const company of axisReady.companies) {
    const queries = decideQueries(company, axisReady.axis);
    ctx.log("Orchestrator", `${company} 向けクエリ`, queries);

    const request = ResearchRequestSchema.parse({
      company,
      limit: axisReady.limit,
      recencyDays: axisReady.recencyDays,
      axis: axisReady.axis
    });

    await bus.emit("research.request", request);

    const summaries = await researchAgent.run(request, ctx);
    await bus.emit("research.result", { company, summaries });

    const policy = decidePolicy(axisReady.recencyDays);
    const qcInput: PolicyCheckInput = {
      company,
      summaries,
      policy
    };

    await bus.emit("qc.request", qcInput);

    const decision = await policyCheckAgent.run(qcInput, ctx);
    await bus.emit("qc.result", decision);

    if (decision.accepted.length === 0) {
      ctx.log("Orchestrator", `${company}: 採用された要約がないため書き込みをスキップします。`);
      continue;
    }

    await bus.emit("write.request", decision);
    const writeResult = await writerAgent.run(decision, ctx);
    results.push(writeResult);
    await bus.emit("write.result", writeResult);
  }

  return results;
}
