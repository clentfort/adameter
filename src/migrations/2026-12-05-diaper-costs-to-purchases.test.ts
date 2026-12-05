import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	diaperCostsToPurchasesMigration,
	getEstimatedPurchaseId,
} from './2026-12-05-diaper-costs-to-purchases';

function createStoreWithChanges(productId: string, timestamps: string[]) {
	const store = createStore();
	timestamps.forEach((timestamp, index) => {
		store.setRow(TABLE_IDS.DIAPER_CHANGES, `${productId}-change-${index}`, {
			diaperProductId: productId,
			timestamp,
		});
	});
	return store;
}

describe('diaperCostsToPurchasesMigration', () => {
	it('turns the manual cost into an estimated purchase weighted by logged changes', () => {
		const store = createStoreWithChanges('pampers', [
			'2026-02-10T08:00:00.000Z',
			'2026-02-01T08:00:00.000Z',
			'2026-02-20T08:00:00.000Z',
		]);
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'pampers', {
			costPerDiaper: 0.3,
			isReusable: false,
			name: 'Pampers',
			profileId: 'ada',
		});

		expect(diaperCostsToPurchasesMigration.migrate(store)).toBe(true);

		expect(
			store.getRow(
				TABLE_IDS.DIAPER_PURCHASES,
				getEstimatedPurchaseId('pampers'),
			),
		).toEqual({
			diaperCount: 3,
			diaperProductId: 'pampers',
			isEstimated: true,
			profileId: 'ada',
			purchaseDate: '2026-02-01',
			totalPrice: 0.9,
		});
		expect(
			store.hasCell(TABLE_IDS.DIAPER_PRODUCTS, 'pampers', 'costPerDiaper'),
		).toBe(false);
	});

	it('is idempotent across repeated and concurrent runs', () => {
		const store = createStoreWithChanges('pampers', [
			'2026-02-01T08:00:00.000Z',
		]);
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'pampers', {
			costPerDiaper: 0.3,
			isReusable: false,
			name: 'Pampers',
		});

		diaperCostsToPurchasesMigration.migrate(store);
		expect(diaperCostsToPurchasesMigration.migrate(store)).toBe(false);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PURCHASES)).toEqual([
			getEstimatedPurchaseId('pampers'),
		]);
	});

	it('leaves reusable products and unused or unpriced disposables untouched', () => {
		const store = createStoreWithChanges('cloth', ['2026-02-01T08:00:00.000Z']);
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', {
			costPerDiaper: 0.05,
			isReusable: true,
			name: 'Cloth',
		});
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'unused', {
			costPerDiaper: 0.3,
			isReusable: false,
			name: 'Unused',
		});
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'unpriced', {
			isReusable: false,
			name: 'Unpriced',
		});
		store.setRow(TABLE_IDS.DIAPER_CHANGES, 'unpriced-change', {
			diaperProductId: 'unpriced',
			timestamp: '2026-02-01T08:00:00.000Z',
		});

		expect(diaperCostsToPurchasesMigration.migrate(store)).toBe(false);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PURCHASES)).toEqual([]);
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', 'costPerDiaper'),
		).toBe(0.05);
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'unused', 'costPerDiaper'),
		).toBe(0.3);
	});
});
