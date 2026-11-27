import { NextResponse } from 'next/server';
import { getVerdict } from '@/lib/rules';
import { findMatches, scoreMatch } from '@/lib/match';
import { lookupAmazonUkHistory, parseAmazonUkUrl } from '@/lib/keepa';
import { getWaybackHistory } from '@/lib/wayback';
import type { Deal, ProductHistory } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const deal = await req.json() as Deal;
    if (!deal.product || !(deal.claimedWas > 0) || !(deal.now >= 0) || !(deal.quantity > 0)) return NextResponse.json({ error: 'Product and valid prices and quantity are required.' }, { status: 400 });
    let archiveSnapshots: Awaited<ReturnType<typeof getWaybackHistory>> = [];
    const reductionAt = new Date(`${deal.reductionDate || '2026-11-27'}T00:00:00Z`).getTime();
    const windowStart = reductionAt - 30 * 86_400_000;
    const inRuleWindow = (date: string) => { const timestamp = new Date(`${date}T12:00:00Z`).getTime(); return timestamp >= windowStart && timestamp < reductionAt; };
    if (deal.productUrl) {
      archiveSnapshots = await getWaybackHistory(deal.productUrl);
      const archiveWindowCount = archiveSnapshots.filter(p => inRuleWindow(p.date)).length;
      const currencies = new Set(archiveSnapshots.map(p => p.currency));
      const compatible = archiveSnapshots.length >= 2 && archiveWindowCount >= 2 && currencies.size === 1 && currencies.has(deal.priceCurrency || 'EUR');
      if (compatible) {
        const history: ProductHistory = { retailer: deal.retailer, product: deal.product, aliases: [], shipsFrom: deal.shipsFrom, history: archiveSnapshots.map(p => ({ date: p.date, price: p.price, currency: p.currency })) };
        const verdict = getVerdict(deal, history);
        return NextResponse.json({ ...verdict, historySource: 'Internet Archive snapshots', historySnapshots: archiveSnapshots, note: `${verdict.note} Compared with ${archiveSnapshots.length} archived snapshots in ${deal.priceCurrency || 'EUR'}. These are periodic snapshots and may miss lower prices between captures.` });
      }
      if (parseAmazonUkUrl(deal.productUrl)) {
        const keepa = await lookupAmazonUkHistory(deal.productUrl);
        const keepaWindowCount = keepa.status === 'ok' ? keepa.history.history.filter(p => inRuleWindow(p.date)).length : 0;
        if (keepa.status === 'ok' && keepaWindowCount >= 2 && (deal.priceCurrency || 'EUR') === 'GBP') {
          const verdict = getVerdict(deal, keepa.history);
          return NextResponse.json({ ...verdict, historySource: 'Keepa · Amazon.co.uk', historySnapshots: archiveSnapshots, note: `${verdict.note} Compared with Keepa Amazon.co.uk own-price history. This applies only to products sold by Amazon itself, not third-party marketplace sellers.` });
        }
      }
    }
    const matches = deal.productUrl && (deal.priceCurrency || 'EUR') !== 'EUR' ? [] : findMatches(deal.product);
    const firstScore = matches[0] ? scoreMatch(deal.product, matches[0]) : 0;
    const secondScore = matches[1] ? scoreMatch(deal.product, matches[1]) : 0;
    const match = firstScore >= 0.65 && firstScore - secondScore >= 0.12 ? matches[0] : null;
    const fallback = getVerdict(deal, match);
    if (deal.productUrl) {
      const currencyMismatch = archiveSnapshots.length >= 2 && new Set(archiveSnapshots.map(p => p.currency)).size === 1 && !new Set(archiveSnapshots.map(p => p.currency)).has(deal.priceCurrency || 'EUR');
      const sourceNote = currencyMismatch ? `Archive history was found in ${archiveSnapshots[0].currency}, but the entered deal uses ${deal.priceCurrency || 'EUR'}; those prices cannot be compared.` : `Wayback returned ${archiveSnapshots.length} snapshots total, ${archiveSnapshots.filter(p => inRuleWindow(p.date)).length} in the 30-day rule window; fewer than two comparable prices were available.`;
      const archiveCurrencyMatches = archiveSnapshots.length > 0 && new Set(archiveSnapshots.map(p => p.currency)).size === 1 && archiveSnapshots[0].currency === (deal.priceCurrency || 'EUR');
      const archiveGraph: ProductHistory | null = archiveCurrencyMatches ? { retailer: deal.retailer, product: deal.product, aliases: [], shipsFrom: deal.shipsFrom, history: archiveSnapshots.map(p => ({ date: p.date, price: p.price, currency: p.currency })) } : null;
      return NextResponse.json({ ...fallback, match: match || archiveGraph, historySource: match ? 'demo data fallback' : archiveGraph ? 'Internet Archive observations · insufficient rule-window coverage' : 'no usable matching history', historySnapshots: archiveSnapshots, note: `${fallback.note} ${sourceNote}${match ? ' The chart and verdict use demo data.' : archiveGraph ? ' The archive points are shown for context only and do not establish the 30-day lowest price.' : ''}` });
    }
    return NextResponse.json(fallback);
  } catch { return NextResponse.json({ error: 'Invalid deal data.' }, { status: 400 }); }
}
