export type Deal = { product: string; retailer: string; claimedWas: number; now: number; shipsFrom: string; quantity: number; reductionDate?: string; productUrl?: string; priceCurrency?: string };
export type PricePoint = { date: string; price: number; currency?: string };
export type HistorySnapshot = { date: string; price: number; currency: string; url: string };
export type ProductHistory = { retailer: string; product: string; aliases: string[]; shipsFrom: string; history: PricePoint[] };
export type Verdict = { status: 'genuine' | 'unverified' | 'misleading'; priorPrice: number | null; realDiscount: number | null; claimedDiscount: number; match: ProductHistory | null; landedCost: number; importCharges: number; note: string; historySource?: string; historySnapshots?: HistorySnapshot[] };
