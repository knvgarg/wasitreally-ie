import { describe, expect, it } from 'vitest';
import { extractSnapshotPrice } from './wayback';
import { parseAmazonUkUrl } from './keepa';

describe('historical price source parsing', () => {
  it('reads JSON-LD offer prices and currencies', () => {
    expect(extractSnapshotPrice('<script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer","price":"49.99","priceCurrency":"GBP"}}</script>')).toEqual({ price: 49.99, currency: 'GBP' });
  });
  it('falls back to price metadata', () => {
    expect(extractSnapshotPrice('<meta property="og:price:amount" content="39.50"><meta property="og:price:currency" content="EUR">')).toEqual({ price: 39.5, currency: 'EUR' });
  });
  it('falls back to a visible currency price', () => {
    expect(extractSnapshotPrice('<main>Sale price £79.95 today</main>')).toEqual({ price: 79.95, currency: 'GBP' });
  });
  it('parses Amazon.co.uk product links for Keepa', () => {
    expect(parseAmazonUkUrl('https://www.amazon.co.uk/dp/B00M0QVG3W/')).toEqual({ asin: 'B00M0QVG3W', domainId: 2 });
  });
});
