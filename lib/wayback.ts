import type { HistorySnapshot } from './types';

type CdxRow = [string, string, string, string, string, string, string];
const resultCache = new Map<string, Promise<HistorySnapshot[]>>();

function getAttr(tag: string, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']*)["']`, 'i'));
  return match?.[1] || '';
}
function amountAndCurrency(value: unknown, currencyHint = ''): { price: number; currency: string } | null {
  const text = String(value ?? '').trim();
  const amount = text.match(/(?:^|[^\d])([0-9]{1,7}(?:[.,][0-9]{1,2})?)(?:$|[^\d])/);
  if (!amount) return null;
  const normalized = amount[1].replace(',', '.'); const price = Number(normalized);
  if (!Number.isFinite(price) || price <= 0) return null;
  const upper = currencyHint.toUpperCase();
  const currency = upper.includes('GBP') || upper.includes('£') || text.includes('£') ? 'GBP' : upper.includes('USD') || upper.includes('$') || text.includes('$') ? 'USD' : upper.includes('EUR') || upper.includes('€') || text.includes('€') ? 'EUR' : 'UNKNOWN';
  return { price, currency };
}
function findOffersPrice(value: unknown): { price: number; currency: string } | null {
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value)) { for (const entry of value) { const found = findOffersPrice(entry); if (found) return found; } return null; }
  const obj = value as Record<string, unknown>;
  if ('offers' in obj) { const found = findOffersPrice(obj.offers); if (found) return found; }
  if (obj.price !== undefined) { const parsed = amountAndCurrency(obj.price, String(obj.priceCurrency || '')); if (parsed) return parsed; }
  for (const child of Object.values(obj)) { if (child && typeof child === 'object') { const found = findOffersPrice(child); if (found) return found; } }
  return null;
}
function extractMetaPrice(html: string): { price: number; currency: string } | null {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const values: Record<string, string> = {};
  for (const tag of tags) {
    const key = (getAttr(tag, 'itemprop') || getAttr(tag, 'property') || getAttr(tag, 'name')).toLowerCase();
    const content = getAttr(tag, 'content'); if (key && content) values[key] = content;
  }
  for (const key of ['price', 'og:price:amount']) {
    if (values[key]) return amountAndCurrency(values[key], values.pricecurrency || values['og:price:currency'] || 'EUR');
  }
  return null;
}
function extractTextPrice(html: string): { price: number; currency: string } | null {
  const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&pound;/gi, '£').replace(/&euro;/gi, '€').replace(/&amp;/gi, '&').replace(/\s+/g, ' ');
  const money = /([€£$])\s?([0-9]{1,7}(?:[.,][0-9]{2})?)/g;
  let match: RegExpExecArray | null;
  while ((match = money.exec(text))) {
    const context = text.slice(Math.max(0, match.index - 100), Math.min(text.length, match.index + match[0].length + 100));
    if (!/price|was|now|sale|offer|cost|€|£/i.test(context)) continue;
    const parsed = amountAndCurrency(`${match[1]}${match[2]}`); if (parsed) return parsed;
  }
  return null;
}
export function extractSnapshotPrice(html: string): { price: number; currency: string } | null {
  const scripts = html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const script of scripts) {
    const body = script.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try { const found = findOffersPrice(JSON.parse(body)); if (found) return found; } catch { /* ignore malformed structured data */ }
  }
  return extractMetaPrice(html) || extractTextPrice(html);
}
function snapshotDate(timestamp: string) { return `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}`; }
async function fetchWithTimeout(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: 'follow' });
  return response.ok ? response.text() : '';
}
async function getHistory(productUrl: string): Promise<HistorySnapshot[]> {
  const parsed = new URL(productUrl);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hostname === 'localhost' || !parsed.hostname.includes('.')) return [];
  const cdx = new URL('https://web.archive.org/cdx/search/cdx');
  cdx.searchParams.set('url', productUrl);
  cdx.searchParams.set('output', 'json');
  cdx.searchParams.set('from', new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10).replace(/-/g, ''));
  cdx.searchParams.set('filter', 'statuscode:200');
  cdx.searchParams.set('collapse', 'timestamp:8');
  cdx.searchParams.set('limit', '60');
  const raw = await fetchWithTimeout(cdx.toString());
  const rows = JSON.parse(raw) as Array<string[] | CdxRow>;
  const snapshots = rows.slice(1).filter((row): row is CdxRow => Array.isArray(row) && row.length >= 7 && /^\d{14}$/.test(String(row[1])) && row[4] === '200').slice(-15).reverse();
  const found = await Promise.all(snapshots.map(async row => {
    try {
      const original = new URL(row[2]);
      if (!['http:', 'https:'].includes(original.protocol) || original.hostname.toLowerCase() !== parsed.hostname.toLowerCase()) return null;
      const archiveUrl = `https://web.archive.org/web/${row[1]}id_/${row[2]}`;
      const html = await fetchWithTimeout(archiveUrl);
      const extracted = extractSnapshotPrice(html);
      return extracted ? { date: snapshotDate(row[1]), ...extracted, url: archiveUrl } : null;
    } catch { return null; }
  }));
  return found.filter((item): item is HistorySnapshot => item !== null).sort((a, b) => a.date.localeCompare(b.date));
}
export function getWaybackHistory(productUrl: string): Promise<HistorySnapshot[]> {
  const cached = resultCache.get(productUrl); if (cached) return cached;
  const result = getHistory(productUrl).catch(() => []);
  resultCache.set(productUrl, result);
  return result;
}
