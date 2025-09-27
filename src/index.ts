import { config as loadEnv } from "dotenv";
import { runOrchestrator } from "./agents/orchestrator.js";

loadEnv();

interface CliArgs {
  doc: string;
  companies: string[];
  limit: number;
  recency: number;
}

function parseArgs(argv: string[]): CliArgs {
  const args = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`引数 ${arg} に値が設定されていません。`);
      }
      args.set(key, value);
      i += 1;
    }
  }

  const doc = args.get("doc");
  const companyList = args.get("companies") ?? "";
  const limitValue = args.get("limit") ?? "3";
  const recencyValue = args.get("recency") ?? "90";

  if (!doc) {
    throw new Error("--doc にWordファイルパスを指定してください。");
  }

  const companies = companyList
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  if (companies.length === 0) {
    throw new Error("--companies に対象企業をカンマ区切りで指定してください。");
  }

  const limit = Number.parseInt(limitValue, 10);
  const recency = Number.parseInt(recencyValue, 10);

  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error("--limit は正の整数で指定してください。");
  }
  if (!Number.isInteger(recency) || recency <= 0) {
    throw new Error("--recency は正の整数で指定してください。");
  }

  return { doc, companies, limit, recency };
}

async function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    const results = await runOrchestrator({
      docPath: args.doc,
      companies: args.companies,
      limit: args.limit,
      recencyDays: args.recency
    });

    console.log("--- 実行結果 ---");
    for (const result of results) {
      console.log(`${result.company}: ${result.written} 件を書き込みました (${result.docPath})`);
    }
  } catch (error) {
    console.error("処理中にエラーが発生しました", error);
    process.exitCode = 1;
  }
}

void main();
