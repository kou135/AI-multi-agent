import { Axis, PolicyConfig, Summary, SummarySchema } from "../schemas.js";

export interface SummarizeParams {
  company: string;
  articleText: string;
  articleTitle: string;
  articleUrl: string;
  publishedAt?: string;
  axis: Axis;
  policy: PolicyConfig;
}

function calculateFitScore(text: string, axis: Axis): number {
  const keywords = axis.keywords ?? [];
  if (keywords.length === 0) {
    return 0.5;
  }
  const lower = text.toLowerCase();
  const hits = keywords.filter((keyword) => lower.includes(keyword.toLowerCase())).length;
  return Math.min(1, hits / keywords.length + 0.4);
}

function fallbackSummary(params: SummarizeParams): Summary {
  const sentences = params.articleText
    .replace(/\s+/g, " ")
    .split(/(?<=[。.!?])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const bullets = sentences.slice(0, Math.min(params.policy.maxBullets, 5)).map((sentence) => sentence.slice(0, params.policy.maxChars));

  if (bullets.length === 0) {
    bullets.push(`${params.company}に関する最新情報が見つかりませんでした。`);
  }

  const combined = bullets.join(" ");
  const summary: Summary = {
    url: params.articleUrl,
    title: params.articleTitle,
    bullets,
    wordCount: combined.length,
    publishedAt: params.publishedAt,
    fitScore: calculateFitScore(combined, params.axis)
  };

  return SummarySchema.parse(summary);
}

export async function summarizeWithLLM(params: SummarizeParams): Promise<Summary> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return fallbackSummary(params);
  }

  const systemPrompt = "あなたは就職活動の候補企業ニュースを要約するアシスタントです。";
  const userPrompt = `以下の記事を日本語で要約してください。\n- 会社名: ${params.company}\n- 記事タイトル: ${params.articleTitle}\n- 文字数制限: ${params.policy.maxChars}\n- 箇条書き最大数: ${params.policy.maxBullets}\n- 出力形式: JSON {\"bullets\": string[], \"fitScore\": number 0-1, \"wordCount\": number }\n- 評価軸キーワード: ${(params.axis.keywords ?? []).join(", ")}\n\n本文:\n${params.articleText}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`LLM API call failed: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("LLMから内容が返却されませんでした。");
    }

    const parsed = JSON.parse(content);
    const bullets: string[] = Array.isArray(parsed.bullets) ? parsed.bullets : [];
    const wordCount = typeof parsed.wordCount === "number" ? parsed.wordCount : bullets.join(" ").length;
    const fitScore = typeof parsed.fitScore === "number" ? parsed.fitScore : calculateFitScore(bullets.join(" "), params.axis);

    const summary: Summary = {
      url: params.articleUrl,
      title: params.articleTitle,
      bullets: bullets.slice(0, params.policy.maxBullets),
      wordCount,
      publishedAt: params.publishedAt,
      fitScore
    };

    return SummarySchema.parse(summary);
  } catch (error) {
    return fallbackSummary(params);
  }
}
