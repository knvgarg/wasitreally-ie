import type { ProductHistory, PricePoint } from './types';

const KEEPA_TIME_OFFSET = 21_564_000;
export function parseAmazonUkUrl(raw: string) {
  try {
    const url = new URL(raw);
    if (!['amazon.co.uk', 'www.amazon.co.uk'].includes(url.hostname.toLowerCase())) return null;
    const match = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i);
    return match ? { asin: match[1].toUpperCase(), domainId: 2 as const } : null;
  } catch { return null; }
}

type KeepaProduct = { title?: string; productType?: number; csv?: Array<number[] | null> };
export type KeepaLookup = { status: 'ok'; history: ProductHistory; latestPrice: number | null } | { status: 'missing_key' | 'not_found' | 'no_history' | 'error' };

export async function lookupAmazonUkHistory(productUrl: string): Promise<KeepaLookup> {
  const parsed = parseAmazonUkUrl(productUrl);
  if (!parsed) return { status: 'not_found' };
  if (!process.env.KEEPA_API_KEY) return { status: 'missing_key' };
  try {
    const url = new URL('https://api.keepa.com/product');
    url.searchParams.set('key', process.env.KEEPA_API_KEY);
    url.searchParams.set('domain', String(parsed.domainId));
    url.searchParams.set('asin', parsed.asin);
    url.searchParams.set('days', '60');
    url.searchParams.set('update', '24');
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000), next: { revalidate: 3600 } });
    if (!response.ok) return { status: 'error' };
    const payload = await response.json() as { products?: KeepaProduct[] };
    const product = payload.products?.[0];
    if (!product || product.productType !== 0) return { status: 'not_found' };
    const amazonCsv = product.csv?.[0];
    if (!amazonCsv?.length) return { status: 'no_history' };
    const history: PricePoint[] = [];
    for (let i = 0; i + 1 < amazonCsv.length; i += 2) {
      const keepaTime = amazonCsv[i]; const cents = amazonCsv[i + 1];
      if (!Number.isFinite(keepaTime) || !Number.isFinite(cents) || cents < 0) continue;
      const date = new Date((keepaTime + KEEPA_TIME_OFFSET) * 60_000).toISOString().slice(0, 10);
      history.push({ date, price: cents / 100 });
    }
    if (!history.length) return { status: 'no_history' };
    return {
      status: 'ok',
      history: { retailer: 'Amazon UK', product: product.title || `Amazon product ${parsed.asin}`, aliases: [], shipsFrom: 'United Kingdom', history },
      latestPrice: history.at(-1)?.price ?? null,
    };
  } catch { return { status: 'error' }; }
}
