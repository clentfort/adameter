import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { describe, expect, it } from 'vitest';
import { createDiaperChanges } from '@/test-utils/factories/diaper-change';
import {
	getDiaperCosts,
	getDisposableReferencePrice,
	getPurchaseTotal,
} from './household-costs';

const NOW = new Date('2026-12-31T12:00:00.000Z');
const RANGE = {
	from: new Date('2026-12-22T00:00:00.000Z'),
	to: new Date('2026-12-31T23:59:59.999Z'),
};

const PRODUCTS: DiaperProduct[] = [
	{ costPerDiaper: 0.25, id: 'a', isReusable: false, name: 'A' },
	{ costPerDiaper: 0.1, id: 'cloth', isReusable: true, name: 'Cloth' },
	{ id: 'no-price', isReusable: false, name: 'No price' },
	{ id: 'free-cloth', isReusable: true, name: 'Cloth without cost' },
];

function purchase(overrides: Partial<DiaperPurchase>): DiaperPurchase {
	return {
		diaperCount: 100,
		diaperProductId: 'a',
		id: 'buy',
		purchaseDate: '2026-12-24',
		totalPrice: 25,
		...overrides,
	};
}

describe('getDiaperCosts', () => {
	it('sums the diapers used and counts changes without a price', () => {
		const costs = getDiaperCosts({
			changes: createDiaperChanges([
				{ diaperProductId: 'a', timestamp: '2026-12-01T10:00:00.000Z' },
				{ diaperProductId: 'a', timestamp: '2026-12-30T10:00:00.000Z' },
				{ diaperProductId: 'cloth', timestamp: '2026-12-31T10:00:00.000Z' },
				{
					diaperProductId: 'free-cloth',
					timestamp: '2026-12-31T10:00:00.000Z',
				},
				{ diaperProductId: 'no-price', timestamp: '2026-12-31T10:00:00.000Z' },
				{ timestamp: '2026-12-31T11:00:00.000Z' },
				// No diaper was used.
				{
					containsUrine: false,
					pottyUrine: true,
					timestamp: '2026-12-31T11:30:00.000Z',
				},
			]),
			now: NOW,
			products: PRODUCTS,
			range: RANGE,
		});

		expect(costs.total).toBeCloseTo(0.35);
		expect(costs.unpricedChanges).toBe(2);
		// Ten days, although only the last two have changes.
		expect(costs.perDay).toBeCloseTo(0.035);
	});

	it('averages over the days since the first change', () => {
		const costs = getDiaperCosts({
			changes: createDiaperChanges([
				{ diaperProductId: 'a', timestamp: '2026-12-30T10:00:00.000Z' },
			]),
			now: NOW,
			products: PRODUCTS,
			range: { from: new Date(0), to: NOW },
		});
		expect(costs.perDay).toBeCloseTo(0.125);
	});

	it('has no costs without changes', () => {
		expect(
			getDiaperCosts({
				changes: [],
				now: NOW,
				products: PRODUCTS,
				range: RANGE,
			}),
		).toEqual({ perDay: 0, total: 0, unpricedChanges: 0 });
	});
});

describe('getPurchaseTotal', () => {
	it('includes a purchase of today before noon', () => {
		const morning = new Date('2026-12-31T08:00:00.000Z');
		expect(
			getPurchaseTotal([purchase({ purchaseDate: '2026-12-31' })], {
				from: new Date(0),
				to: morning,
			}),
		).toBe(25);
	});

	it('sums what was paid in the range, without estimates', () => {
		expect(
			getPurchaseTotal(
				[
					purchase({ totalPrice: 20 }),
					purchase({ purchaseDate: '2026-12-22', totalPrice: 5 }),
					purchase({ purchaseDate: '2026-12-21' }),
					purchase({ isEstimated: true }),
				],
				RANGE,
			),
		).toBe(25);
	});
});

describe('getDisposableReferencePrice', () => {
	it('weighs purchases of existing products by their number of diapers', () => {
		expect(
			getDisposableReferencePrice(
				[
					purchase({ diaperCount: 100, totalPrice: 20 }),
					purchase({ diaperCount: 300, totalPrice: 100 }),
					purchase({ diaperProductId: 'deleted', totalPrice: 900 }),
				],
				PRODUCTS,
			),
		).toBeCloseTo(0.3);
	});

	it('is unknown without a paid purchase', () => {
		expect(getDisposableReferencePrice([], PRODUCTS)).toBeNull();
		expect(
			getDisposableReferencePrice([purchase({ totalPrice: 0 })], PRODUCTS),
		).toBeNull();
	});
});
