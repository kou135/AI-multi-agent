interface FetchHtmlOptions {
  signal?: AbortSignal;
}

export async function fetchHtml(url: string, options: FetchHtmlOptions = {}): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "user-agent": "MastraLite/0.1 (+https://example.com)"
    },
    signal: options.signal
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch HTML from ${url}: ${response.status} ${response.statusText}`);
  }

  return await response.text();
}
