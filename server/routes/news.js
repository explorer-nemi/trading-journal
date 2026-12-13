import express from 'express';
import Parser from 'rss-parser';

const router = express.Router();
const parser = new Parser({
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  },
  timeout: 8000
});

const FEEDS = [
  { source: 'Business Standard', url: 'https://www.business-standard.com/rss/markets-106.rss' },
  { source: 'Business Standard', url: 'https://www.business-standard.com/rss/latest.rss' },
  { source: 'Mint', url: 'https://www.livemint.com/rss/markets' },
  { source: 'Mint', url: 'https://www.livemint.com/rss/money' }
];
const BUSINESS_STANDARD_ORIGIN = 'https://www.business-standard.com';
const BUSINESS_STANDARD_LATEST_PAGE = `${BUSINESS_STANDARD_ORIGIN}/latest-news`;

// High-impact Indian & Global market keywords + sector tags
const SECTOR_RULES = [
  { tag: 'MACRO / RBI', keywords: ['rbi', 'fed', 'fomc', 'inflation', 'cpi', 'gdp', 'repo rate', 'monetary policy', 'budget', 'tariff', 'fiscal', 'mpc', 'yield'] },
  { tag: 'INDEX / FLOWS', keywords: ['nifty', 'sensex', 'bank nifty', 'fii', 'dii', 'sebi', 'ipo', 'block deal', 'bulk deal', 'market outlook', 'stock market', 'shares', 'stocks', 'dalal street', 'wall street', 'dow', 's&p'] },
  { tag: 'BANKING', keywords: ['bank', 'nbfc', 'credit growth', 'npa', 'lending', 'hdfc', 'icici', 'sbi', 'kotak', 'axis', 'indusind', 'bajaj finance'] },
  { tag: 'IT / TECH', keywords: ['it sector', 'it stocks', 'tcs', 'infosys', 'wipro', 'hcl', 'tech mahindra', 'nasdaq', 'ai', 'semiconductor', 'software'] },
  { tag: 'AUTO / EV', keywords: ['auto', 'ev', 'electric vehicle', 'maruti', 'tata motors', 'mahindra', 'bajaj auto', 'sales data', 'eicher', 'hero motocorp'] },
  { tag: 'PHARMA', keywords: ['pharma', 'usfda', 'drug', 'sun pharma', 'cipla', 'dr reddy', 'healthcare', 'biocon', 'lupin'] },
  { tag: 'COMMODITIES', keywords: ['crude', 'oil', 'brent', 'gold', 'silver', 'rupee', 'inr', 'usd', 'metal', 'steel', 'copper', 'tata steel', 'jsw'] },
  { tag: 'EARNINGS', keywords: ['q1', 'q2', 'q3', 'q4', 'quarterly results', 'net profit', 'revenue', 'ebitda', 'dividend', 'merger', 'stake', 'buyback', 'order win'] }
];

const IMPORTANCE_RULES = [
  {
    importance: 'high',
    keywords: [
      'rbi policy', 'reserve bank of india', 'federal reserve', 'fomc', 'interest rate',
      'repo rate', 'rate cut', 'rate hike', 'inflation', 'cpi', 'gdp', 'market crash',
      'crashes', 'crash', 'plunges', 'plunge', 'surges', 'surge', 'record high',
      'record low', 'bankruptcy', 'default', 'fraud', 'sebi bans', 'ban on', 'war'
    ]
  },
  {
    importance: 'medium',
    keywords: [
      'quarterly results', 'earnings', 'net profit', 'revenue', 'dividend', 'buyback',
      'stake sale', 'block deal', 'bulk deal', 'ipo', 'order win', 'sales data',
      'investment', 'expansion', 'launch', 'merger', 'acquisition', 'downgrade',
      'launches', 'launched', 'unveils', 'unveiled', 'upgrade', 'guidance',
      'major order', 'wins order', 'bags order'
    ]
  }
];

let cache = { timestamp: 0, data: [] };
let latestCache = { timestamp: 0, data: [] };
const CACHE_TTL_MS = 15 * 60 * 1000;
const LATEST_CACHE_TTL_MS = 60 * 1000;

function containsKeyword(text, keyword) {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

function classifyArticle(title = '', snippet = '') {
  const text = `${title} ${snippet}`.toLowerCase();
  for (const rule of SECTOR_RULES) {
    if (rule.keywords.some((kw) => text.includes(kw))) {
      return rule.tag;
    }
  }
  return null;
}

export function classifyImportance(title = '', snippet = '') {
  const text = `${title} ${snippet}`.toLowerCase();
  for (const rule of IMPORTANCE_RULES) {
    if (rule.keywords.some((keyword) => containsKeyword(text, keyword))) {
      return rule.importance;
    }
  }
  return 'low';
}

function mapFeedItems(items, source) {
  return (items || []).map((item) => ({
    id: item.guid || item.link || `${source}-${item.title}`,
    source,
    title: (item.title || '').trim(),
    link: item.link,
    pubDate: item.isoDate || item.pubDate || new Date().toISOString(),
    snippet: (item.contentSnippet || item.content || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180)
  }));
}

export function formatLatestArticles(items = []) {
  const seen = new Set();
  return items
    .map((item) => {
      const title = (item.heading1 || item.title || '').trim();
      const rawLink = item.article_url || item.url || item.link || '';
      const link = rawLink ? new URL(rawLink, BUSINESS_STANDARD_ORIGIN).href : '';
      const rawDate = item.published_date || item.isoDate || item.pubDate;
      const timestamp = Number(rawDate);
      const dateValue = Number.isFinite(timestamp) && timestamp > 1_000_000_000 && timestamp < 100_000_000_000
        ? timestamp * 1000
        : rawDate || Date.now();
      const parsedDate = new Date(dateValue);
      const snippet = (item.sub_heading || item.contentSnippet || item.content || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180);

      return {
        id: item.article_id || item.guid || link || `Business Standard-${title}`,
        source: 'Business Standard',
        title,
        link,
        pubDate: Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString(),
        snippet
      };
    })
    .filter((item) => item.title && item.link)
    .filter((item) => {
      if (seen.has(item.link)) return false;
      seen.add(item.link);
      return true;
    })
    .map((item) => ({
      ...item,
      sector: classifyArticle(item.title, item.snippet) || 'LATEST',
      importance: classifyImportance(item.title, item.snippet)
    }))
    .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate))
    .slice(0, 40);
}

router.get('/latest', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh && Date.now() - latestCache.timestamp < LATEST_CACHE_TTL_MS && latestCache.data.length > 0) {
    return res.json(latestCache.data);
  }

  try {
    const response = await fetch(BUSINESS_STANDARD_LATEST_PAGE, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error(`Latest page returned HTTP ${response.status}`);

    const html = await response.text();
    const stateMatch = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!stateMatch) throw new Error('Latest page article data was not found');
    const pageData = JSON.parse(stateMatch[1]);
    const latestItems = pageData?.props?.pageProps?.newsData;
    if (!Array.isArray(latestItems)) throw new Error('Latest article list was not found');

    const items = formatLatestArticles(latestItems);
    if (items.length > 0) {
      latestCache = { timestamp: Date.now(), data: items };
    }
    return res.json(items.length > 0 ? items : latestCache.data);
  } catch (err) {
    console.error('Business Standard latest feed error:', err.message);
    if (latestCache.data.length > 0) return res.json(latestCache.data);
    return res.status(502).json({ error: 'Unable to fetch Business Standard latest news' });
  }
});

router.get('/', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh && Date.now() - cache.timestamp < CACHE_TTL_MS && cache.data.length > 0) {
    return res.json(cache.data);
  }

  try {
    const results = await Promise.allSettled(
      FEEDS.map(async (feed) => {
        const parsed = await parser.parseURL(feed.url);
        return mapFeedItems(parsed.items, feed.source);
      })
    );

    const merged = results
      .filter((r) => r.status === 'fulfilled')
      .flatMap((r) => r.value)
      .filter((item) => item.title && item.link);

    // Filter only market-moving headlines & deduplicate by title prefix
    const seen = new Set();
    const highImpact = [];

    for (const item of merged) {
      const sector = classifyArticle(item.title, item.snippet);
      if (!sector) continue;

      const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      highImpact.push({ ...item, sector, importance: classifyImportance(item.title, item.snippet) });
    }

    highImpact.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
    const finalItems = highImpact.slice(0, 30);

    if (finalItems.length > 0) {
      cache = { timestamp: Date.now(), data: finalItems };
    }
    res.json(finalItems.length > 0 ? finalItems : cache.data);
  } catch (err) {
    console.error('News feed error:', err.message);
    if (cache.data.length > 0) return res.json(cache.data);
    res.status(500).json({ error: 'Unable to fetch market news feeds' });
  }
});

export default router;
