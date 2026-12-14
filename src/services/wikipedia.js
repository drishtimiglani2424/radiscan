const WIKIPEDIA_SEARCH_ENDPOINT = 'https://en.wikipedia.org/w/api.php';
const WIKIPEDIA_SUMMARY_BASE = 'https://en.wikipedia.org/api/rest_v1/page/summary';
export const WIKIPEDIA_PAGE_LIMIT = 10;

const HTML_ENTITY_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * Strips MediaWiki search match HTML tags and decodes common entities into plain text.
 */
export function stripSearchSnippet(snippet = '') {
  return String(snippet)
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#039|#39|nbsp);/g, (entity) => HTML_ENTITY_MAP[entity] || entity)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a Wikipedia page title for REST v1 summary and article URLs.
 */
function encodeWikiTitle(title = '') {
  return encodeURIComponent(String(title).trim().replace(/\s+/g, '_'));
}

export function buildWikipediaArticleUrl(title) {
  return `https://en.wikipedia.org/wiki/${encodeWikiTitle(title)}`;
}

/**
 * Fetches the REST v1 summary (title, thumbnail, extract, canonical URL) for a Wikipedia article.
 * Falls back cleanly to search snippet data if an individual summary endpoint returns non-OK.
 */
export async function fetchWikipediaSummary(
  title,
  { signal, fallbackSnippet = '', pageid } = {}
) {
  const fallbackExtract =
    stripSearchSnippet(fallbackSnippet) ||
    'Open the full Wikipedia article for detailed reference information.';

  const fallbackResult = {
    pageid: pageid ?? title,
    title,
    description: '',
    extract: fallbackExtract,
    thumbnail: null,
    articleUrl: buildWikipediaArticleUrl(title),
    type: 'standard',
  };

  try {
    const response = await fetch(
      `${WIKIPEDIA_SUMMARY_BASE}/${encodeWikiTitle(title)}`,
      { signal }
    );

    if (!response.ok) {
      return fallbackResult;
    }

    const data = await response.json();
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }

    return {
      pageid: pageid ?? data.pageid ?? title,
      title: data.title || title,
      description: data.description || '',
      extract: data.extract || fallbackExtract,
      thumbnail: data.thumbnail?.source
        ? {
            source: data.thumbnail.source,
            width: data.thumbnail.width || null,
            height: data.thumbnail.height || null,
          }
        : null,
      articleUrl:
        data.content_urls?.desktop?.page ||
        data.content_urls?.mobile?.page ||
        buildWikipediaArticleUrl(data.title || title),
      type: data.type || 'standard',
    };
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) {
      throw error;
    }
    return fallbackResult;
  }
}

/**
 * Searches Wikipedia articles and enriches each result with its REST v1 summary.
 * Supports cancellation via AbortSignal and pagination via sroffset.
 */
export async function searchWikipedia(
  query,
  { offset = 0, limit = WIKIPEDIA_PAGE_LIMIT, signal } = {}
) {
  const trimmedQuery = String(query || '').trim();
  if (!trimmedQuery) {
    return {
      results: [],
      totalHits: 0,
      nextOffset: null,
      hasMore: false,
    };
  }

  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.max(1, Math.min(20, Number(limit) || WIKIPEDIA_PAGE_LIMIT));

  const searchUrl =
    `${WIKIPEDIA_SEARCH_ENDPOINT}?action=query&list=search` +
    `&srsearch=${encodeURIComponent(trimmedQuery)}` +
    `&format=json&origin=*&srlimit=${safeLimit}&sroffset=${safeOffset}`;

  const response = await fetch(searchUrl, { signal });
  if (!response.ok) {
    throw new Error(`Wikipedia search failed (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (data?.error) {
    throw new Error(data.error.info || 'Wikipedia API returned an error.');
  }

  const searchItems = Array.isArray(data?.query?.search) ? data.query.search : [];
  const totalHits = Number(data?.query?.searchinfo?.totalhits ?? 0);
  const nextOffset =
    typeof data?.continue?.sroffset === 'number' ? data.continue.sroffset : null;

  if (searchItems.length === 0) {
    return {
      results: [],
      totalHits,
      nextOffset: null,
      hasMore: false,
    };
  }

  const results = await Promise.all(
    searchItems.map((item) =>
      fetchWikipediaSummary(item.title, {
        signal,
        fallbackSnippet: item.snippet,
        pageid: item.pageid,
      })
    )
  );

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  return {
    results,
    totalHits,
    nextOffset,
    hasMore: nextOffset !== null,
  };
}
