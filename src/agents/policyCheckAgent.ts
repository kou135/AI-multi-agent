import { defineAgent } from "../framework/mastra-lite.js";
import {
  PolicyConfig,
  QCDecision,
  QCDecisionSchema,
  Summary,
  SummarySchema
} from "../schemas.js";

export interface PolicyCheckInput {
  company: string;
  summaries: Summary[];
  policy: PolicyConfig;
}

function isRecent(publishedAt: string | undefined, recencyDays: number): boolean {
  if (!publishedAt) {
    return true;
  }
  const publishedTime = new Date(publishedAt).getTime();
  if (Number.isNaN(publishedTime)) {
    return false;
  }
  const threshold = Date.now() - recencyDays * 24 * 60 * 60 * 1000;
  return publishedTime >= threshold;
}

function trimBulletsToPolicy(bullets: string[], maxChars: number, maxBullets: number): { bullets: string[]; wordCount: number } {
  const selected = bullets.slice(0, maxBullets);
  const adjusted: string[] = [];
  let remaining = maxChars;

  for (const bullet of selected) {
    if (remaining <= 0) {
      break;
    }
    const trimmed = bullet.length > remaining ? bullet.slice(0, remaining) : bullet;
    adjusted.push(trimmed);
    remaining -= trimmed.length;
  }

  const wordCount = adjusted.join(" ").length;
  return { bullets: adjusted, wordCount };
}

export const policyCheckAgent = defineAgent<PolicyCheckInput, QCDecision>(
  "policy-check-agent",
  async (input, ctx) => {
    const accepted: Summary[] = [];
    const rejected: Array<{ summary: Summary; reason: string }> = [];

    for (const candidate of input.summaries) {
      const summary = SummarySchema.parse(candidate);
      const { bullets, wordCount } = trimBulletsToPolicy(
        summary.bullets,
        input.policy.maxChars,
        input.policy.maxBullets
      );

      const normalized: Summary = {
        ...summary,
        bullets,
        wordCount
      };

      if (normalized.fitScore < input.policy.minFitScore) {
        rejected.push({ summary: normalized, reason: "適合スコアが閾値未満でした。" });
        continue;
      }

      if (!isRecent(normalized.publishedAt, input.policy.recencyDays)) {
        rejected.push({ summary: normalized, reason: "記事が規定より古い日付でした。" });
        continue;
      }

      accepted.push(normalized);
    }

    const decision = QCDecisionSchema.parse({
      company: input.company,
      accepted,
      rejected
    });

    ctx.log(
      "PolicyCheckAgent",
      `${input.company} の要約を判定しました。合格 ${accepted.length} 件 / 失格 ${rejected.length} 件`
    );
    return decision;
  }
);
