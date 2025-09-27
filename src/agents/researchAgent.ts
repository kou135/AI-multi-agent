import { XMLParser } from "fast-xml-parser";
import { defineAgent } from "../framework/mastra-lite.js";
import {
  Article,
  ArticleSchema,
  PolicyConfigSchema,
  ResearchRequest,
  Summary
} from "../schemas.js";
import { fetchHtml } from "../tools/fetchHtml.js";
import { extractMainText } from "../tools/extractMainText.js";
import { summarizeWithLLM } from "../tools/llm.js";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });

interface FeedItem {
  title: string;
  link: string;
  pubDate?: string;
}

const SOURCE_DOMAINS = ["techcrunch.com", "reuters.com"];

async function fetchFeedItems(query: string, domain: string, limit: number): Promise<FeedItem[]> {
  const rssUrl =
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(`site:${domain} ${query}`) +
    "&hl=ja&gl=JP&ceid=JP:ja";

  try {
    const xml = await fetchHtml(rssUrl);
    const parsed = parser.parse(xml) as any;
    const items = parsed?.rss?.channel?.item;

    if (!items) {
      return [];
    }

    const normalized = Array.isArray(items) ? items : [items];
    return normalized
      .slice(0, limit)
      .map((item) => ({
        title: item.title,
        link: item.link,
        pubDate: item.pubDate
      }))
      .filter((item) => typeof item.link === "string" && item.link.startsWith("http"));
  } catch (error) {
    console.error("RSS取得に失敗しました", domain, error);
    return [];
  }
}

async function buildArticles(request: ResearchRequest): Promise<Article[]> {
  const articles: Article[] = [];
  const seen = new Set<string>();

  for (const domain of SOURCE_DOMAINS) {
    if (articles.length >= request.limit) {
      break;
    }

    const feedItems = await fetchFeedItems(request.company, domain, request.limit);
    for (const item of feedItems) {
      if (articles.length >= request.limit) {
        break;
      }
      if (!item.link || seen.has(item.link)) {
        continue;
      }

      try {
        const html = await fetchHtml(item.link);
        const extracted = extractMainText(html);
        if (extracted.text.length < 100) {
          continue;
        }
        const article = ArticleSchema.parse({
          url: item.link,
          title: extracted.title || item.title || request.company,
          text: extracted.text,
          publishedAt: extracted.publishedAt ?? item.pubDate
        });
        articles.push(article);
        seen.add(article.url);
      } catch (error) {
        console.error("記事取得に失敗しました", item.link, error);
      }
    }
  }

  return articles.slice(0, request.limit);
}

export const researchAgent = defineAgent<ResearchRequest, Summary[]>(
  "research-agent",
  async (request, ctx) => {
    const policy = PolicyConfigSchema.parse({ recencyDays: request.recencyDays });
    ctx.log("ResearchAgent", `${request.company} の記事調査を開始します。`);

    const articles = await buildArticles(request);
    const summaries: Summary[] = [];

    for (const article of articles) {
      const summary = await summarizeWithLLM({
        company: request.company,
        articleText: article.text,
        articleTitle: article.title,
        articleUrl: article.url,
        publishedAt: article.publishedAt,
        axis: request.axis,
        policy
      });
      summaries.push(summary);
    }

    ctx.log("ResearchAgent", `${summaries.length} 件の要約を生成しました。`);
    return summaries;
  }
);
