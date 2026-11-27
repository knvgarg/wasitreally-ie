import { DUTY_THRESHOLD_EUR, EU_SHIP_FROM, HANDLING_FEE_PER_ITEM, IMPORT_DUTY_PER_ITEM } from './config';
import type { Deal, ProductHistory, Verdict } from './types';

export function lowestPriorPrice(history: ProductHistory['history'], reductionDate: string, days = 30): number | null {
  const end = new Date(`${reductionDate}T00:00:00Z`).getTime();
  const start = end - days * 86400000;
  const prices = history.filter(p => { const t = new Date(`${p.date}T12:00:00Z`).getTime(); return t >= start && t < end; }).map(p => p.price);
  return prices.length ? Math.min(...prices) : null;
}

export function calculateLandedCost(deal: Deal) {
  if (deal.priceCurrency && deal.priceCurrency !== 'EUR') return { importCharges: 0, landedCost: deal.now * deal.quantity, note: `Prices are in ${deal.priceCurrency}; import-charge estimates are available only for euro prices.` };
  const source = deal.shipsFrom.trim().toLowerCase();
  const outsideEU = !(EU_SHIP_FROM.includes(source) || source.endsWith('(eu)'));
  if (!outsideEU) return { importCharges: 0, landedCost: deal.now * deal.quantity, note: 'No extra import charges expected for shipments from Ireland, Northern Ireland or the EU.' };
  const duty = deal.now * deal.quantity <= DUTY_THRESHOLD_EUR ? IMPORT_DUTY_PER_ITEM * deal.quantity : 0;
  const handling = HANDLING_FEE_PER_ITEM * deal.quantity;
  const importCharges = duty + handling;
  return { importCharges, landedCost: deal.now * deal.quantity + importCharges, note: 'Estimate excludes VAT. VAT also applies to imports from outside the EU; check the retailer and delivery terms.' };
}

export function getVerdict(deal: Deal, matched: ProductHistory | null, reductionDate = deal.reductionDate || '2026-11-27'): Verdict {
  const claimedDiscount = deal.claimedWas > 0 ? Math.max(0, (deal.claimedWas - deal.now) / deal.claimedWas) : 0;
  const priorPrice = matched ? lowestPriorPrice(matched.history, reductionDate) : null;
  const realDiscount = priorPrice === null || priorPrice <= 0 ? null : Math.max(0, (priorPrice - deal.now) / priorPrice);
  const status = priorPrice === null ? 'unverified' : deal.claimedWas > priorPrice ? 'misleading' : 'genuine';
  const cost = calculateLandedCost(deal);
  const verdictNote = status === 'misleading' ? 'Likely misleading under the 30-day rule: the claimed WAS price is higher than the lowest recorded price in the 30 days before the reduction.' : status === 'unverified' ? 'There is not enough matching price history to verify the 30-day prior price. Check with the retailer or contact the CCPC.' : 'The claimed WAS price is no higher than the lowest recorded price in the 30 days before the reduction.';
  const note = `${verdictNote} ${cost.note}`;
  return { status, priorPrice, realDiscount, claimedDiscount, match: matched, ...cost, note };
}
