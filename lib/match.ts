import type { ProductHistory } from './types';
import data from '../data/priceHistory.json';
export const priceHistory = data as ProductHistory[];
export function scoreMatch(query: string, entry: ProductHistory): number {
  const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(t => t.length > 1);
  const q = new Set(tokens(query)); const candidates = [entry.product, ...entry.aliases].map(tokens);
  return Math.max(...candidates.map(ts => ts.filter(t => q.has(t)).length / Math.max(1, new Set(ts).size)));
}
export function findMatches(query: string) { return priceHistory.map(item => ({ item, score: scoreMatch(query, item) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(x => x.item); }
export function matchProduct(query: string): ProductHistory | null { return findMatches(query)[0] || null; }
