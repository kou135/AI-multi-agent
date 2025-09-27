import { load } from "cheerio";

export interface ExtractedArticle {
  title: string;
  text: string;
  publishedAt?: string;
}

function collectParagraphText($: ReturnType<typeof load>): string {
  const selectors = ["article p", "main p", "div p", "body p"];
  for (const selector of selectors) {
    const paragraphs = $(selector)
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);
    const text = paragraphs.join("\n").trim();
    if (text.length > 0) {
      return text;
    }
  }
  return "";
}

function findPublishedAt($: ReturnType<typeof load>): string | undefined {
  const metaSelectors = [
    "meta[property='article:published_time']",
    "meta[name='pubdate']",
    "meta[name='publish-date']",
    "meta[name='date']",
    "meta[itemprop='datePublished']"
  ];
  for (const selector of metaSelectors) {
    const content = $(selector).attr("content");
    if (content) {
      return content;
    }
  }
  const timeTag = $("time").attr("datetime");
  if (timeTag) {
    return timeTag;
  }
  return undefined;
}

export function extractMainText(html: string): ExtractedArticle {
  const $ = load(html);
  const title = $("title").first().text().trim() || "Untitled";
  const text = collectParagraphText($);
  const publishedAt = findPublishedAt($);

  return {
    title,
    text,
    publishedAt
  };
}
