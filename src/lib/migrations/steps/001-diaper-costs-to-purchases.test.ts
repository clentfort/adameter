import { describe, expect, it } from 'vitest';
import { migrate } from '../test-utils';
import { diaperCostsToPurchases } from './001-diaper-costs-to-purchases';

function migrateDiapers(
	products: Record<string, Record<string, boolean | number | string>>,
	changes: Record<string, Record<string, string>>,
	purchases: Record<string, Record<string, boolean | number | string>> = {},
) {
	const [tables] = migrate(diaperCostsToPurchases, [
		{
			diaperChanges: changes,
			diaperProducts: products,
			diaperPurchases: purchases,
		},
		{},
	]);
	return {
		products: tables.diaperProducts,
		purchases: tables.diaperPurchases ?? {},
	};
}

describe('001 diaper costs to purchases', () => {
	it('creates one estimated purchase per disposable product with changes', () => {
		const { products, purchases } = migrateDiapers(
			{
				p1: { costPerDiaper: 0.333, name: 'A', profileId: 'kid' },
				p2: { costPerDiaper: 0.2, isReusable: false, name: 'B' },
			},
			{
				c1: { diaperProductId: 'p1', timestamp: '2026-03-02T23:30:00.000Z' },
				c2: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' },
				c3: { diaperProductId: 'p2', timestamp: '2026-03-04T10:00:00.000Z' },
			},
		);

		expect(purchases).toEqual({
			'estimated-p1': {
				diaperCount: 2,
				diaperProductId: 'p1',
				isEstimated: true,
				profileId: 'kid',
				purchaseDate: '2026-03-01',
				totalPrice: 0.67,
			},
			'estimated-p2': {
				diaperCount: 1,
				diaperProductId: 'p2',
				isEstimated: true,
				purchaseDate: '2026-03-04',
				totalPrice: 0.2,
			},
		});
		expect(products).toEqual({
			p1: { name: 'A', profileId: 'kid' },
			p2: { isReusable: false, name: 'B' },
		});
	});

	it('dates the purchase on the local day of the earliest change', () => {
		const { purchases } = migrateDiapers(
			{ p1: { costPerDiaper: 1, name: 'A' } },
			{
				c1: { diaperProductId: 'p1', timestamp: '2026-03-02T08:00:00' },
				c2: { diaperProductId: 'p1', timestamp: '2026-03-01T23:30:00' },
			},
		);
		expect(purchases['estimated-p1'].purchaseDate).toBe('2026-03-01');
	});

	it('reads costs that imports stored as text', () => {
		const { products, purchases } = migrateDiapers(
			{ p1: { costPerDiaper: ' 0.25 ', name: 'A' } },
			{
				c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' },
				c2: { diaperProductId: 'p1', timestamp: '2026-03-02T10:00:00.000Z' },
			},
		);
		expect(purchases['estimated-p1'].totalPrice).toBe(0.5);
		expect(products.p1).toEqual({ name: 'A' });
	});

	it('only counts changes with a product and a valid time', () => {
		const { purchases } = migrateDiapers(
			{ p1: { costPerDiaper: 1, name: 'A' } },
			{
				c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' },
				c2: { diaperProductId: 'p1', timestamp: 'not a date' },
				c3: { diaperProductId: 'p1', timestamp: '' },
				c4: { timestamp: '2026-03-01T10:00:00.000Z' },
			},
		);
		expect(purchases['estimated-p1'].diaperCount).toBe(1);
	});

	it('leaves reusable products and products without changes alone', () => {
		const { products, purchases } = migrateDiapers(
			{
				cloth: { costPerDiaper: 0.5, isReusable: true, name: 'Cloth' },
				unused: { costPerDiaper: 0.4, name: 'Unused' },
			},
			{
				c1: {
					diaperProductId: 'cloth',
					timestamp: '2026-03-01T10:00:00.000Z',
				},
			},
		);
		expect(purchases).toEqual({});
		expect(products).toEqual({
			cloth: { costPerDiaper: 0.5, isReusable: true, name: 'Cloth' },
			unused: { costPerDiaper: 0.4, name: 'Unused' },
		});
	});

	it('keeps costs it cannot turn into a purchase', () => {
		const products = {
			free: { costPerDiaper: 0, name: 'Free' },
			negative: { costPerDiaper: -1, name: 'Negative' },
			text: { costPerDiaper: 'cheap', name: 'Text' },
		};
		const changes = Object.fromEntries(
			Object.keys(products).map((productId) => [
				productId,
				{ diaperProductId: productId, timestamp: '2026-03-01T10:00:00.000Z' },
			]),
		);

		const migrated = migrateDiapers(products, changes);

		expect(migrated.purchases).toEqual({});
		expect(migrated.products).toEqual(products);
	});

	it('does not copy an empty profile id', () => {
		const { purchases } = migrateDiapers(
			{ p1: { costPerDiaper: 1, name: 'A', profileId: '' } },
			{ c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' } },
		);
		expect(purchases['estimated-p1']).not.toHaveProperty('profileId');
	});

	it('keeps an estimated purchase that already exists', () => {
		const existing = {
			diaperCount: 9,
			diaperProductId: 'p1',
			isEstimated: true,
			purchaseDate: '2026-01-01',
			totalPrice: 5,
		};
		const { products, purchases } = migrateDiapers(
			{ p1: { costPerDiaper: 0.3, name: 'A' } },
			{ c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' } },
			{ 'estimated-p1': existing },
		);
		expect(purchases).toEqual({ 'estimated-p1': existing });
		expect(products.p1).toEqual({ name: 'A' });
	});

	it('changes nothing in data in the new shape', () => {
		const content = {
			diaperChanges: {
				c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' },
			},
			diaperProducts: { p1: { name: 'A' } },
			diaperPurchases: {
				buy: {
					diaperCount: 10,
					diaperProductId: 'p1',
					purchaseDate: '2026-03-01',
					totalPrice: 3,
				},
			},
		};
		expect(migrate(diaperCostsToPurchases, [content, {}])).toEqual([
			content,
			{},
		]);
	});
});
