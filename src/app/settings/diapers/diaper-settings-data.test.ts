import { createStore } from 'tinybase';
import { describe, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { saveProduct, savePurchase } from './diaper-settings-data';

vi.mock('@/utils/device-id', () => ({ getDeviceId: () => 'test-device' }));

const draft = {
	diaperCount: 20,
	diaperProductId: 'target',
	id: 'purchase',
	purchaseDate: '2026-03-16',
	totalPrice: 5,
};
const newProduct = {
	mode: 'add',
	newProductName: '  Cloud  Plus  ',
	ownerId: 'ada',
} as const;

function setup() {
	return createStore().setTables({
		[TABLE_IDS.PROFILES]: { ada: { name: 'Ada' }, ben: { name: 'Ben' } },
	});
}

describe('diaper settings writes', () => {
	it('publishes the new product and purchase together in one local transaction', () => {
		const store = setup();
		const snapshots: unknown[] = [];
		store.addTablesListener((latest) =>
			snapshots.push({
				product: latest.getRow(TABLE_IDS.DIAPER_PRODUCTS, 'target'),
				purchase: latest.getRow(TABLE_IDS.DIAPER_PURCHASES, 'purchase'),
			}),
		);

		expect(savePurchase(store, draft, newProduct)).toBeUndefined();
		expect(snapshots).toEqual([
			{
				product: {
					deviceId: 'test-device',
					isReusable: false,
					name: 'Cloud Plus',
					profileId: 'ada',
				},
				purchase: {
					deviceId: 'test-device',
					diaperCount: 20,
					diaperProductId: 'target',
					profileId: 'ada',
					purchaseDate: '2026-03-16',
					totalPrice: 5,
				},
			},
		]);
	});

	it('creates neither row when purchase validation fails or its profile was removed', () => {
		const store = setup();
		expect(savePurchase(store, { ...draft, diaperCount: 0 }, newProduct)).toBe(
			'invalid',
		);
		store.delRow(TABLE_IDS.PROFILES, 'ada');
		expect(savePurchase(store, draft, newProduct)).toBe('stale');
		expect(store.getTable(TABLE_IDS.DIAPER_PRODUCTS)).toEqual({});
		expect(store.getTable(TABLE_IDS.DIAPER_PURCHASES)).toEqual({});
	});

	it.each([
		{ archived: false, isReusable: false, profileId: 'ben' },
		{ archived: false, isReusable: true, profileId: 'ada' },
		{ archived: true, isReusable: false, profileId: 'ada' },
	])(
		'rejects retargeting a purchase to an incompatible product (%j)',
		(target) => {
			const store = setup();
			const original = {
				...draft,
				diaperProductId: 'original',
				profileId: 'ada',
			};
			const { id, ...row } = original;
			store.setRow(TABLE_IDS.DIAPER_PURCHASES, id, row);
			store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'target', {
				name: 'Cloud',
				...target,
			});
			expect(
				savePurchase(
					store,
					{ ...original, diaperProductId: 'target' },
					{ mode: 'edit', original },
				),
			).toBe('invalid');
			expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, id)).toEqual(row);
		},
	);

	it('does not silently move a purchase whose owner changed while the editor was open', () => {
		const store = setup();
		const original = { ...draft, profileId: 'ada' };
		const { id, ...row } = original;
		store.setRow(TABLE_IDS.DIAPER_PURCHASES, id, { ...row, profileId: 'ben' });
		expect(
			savePurchase(
				store,
				{ ...original, totalPrice: 20 },
				{ mode: 'edit', original },
			),
		).toBe('stale');
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, id)).toEqual({
			...row,
			profileId: 'ben',
		});
	});

	it('keeps an unassigned legacy purchase unassigned during product correction', () => {
		const store = setup();
		const original = { ...draft, diaperProductId: 'original' };
		const { id, ...row } = original;
		store.setRow(TABLE_IDS.DIAPER_PURCHASES, id, row);
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'target', {
			isReusable: false,
			name: 'Cloud',
		});
		expect(
			savePurchase(store, draft, { mode: 'edit', original }),
		).toBeUndefined();
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, id)).toMatchObject({
			diaperProductId: 'target',
		});
		expect(store.hasCell(TABLE_IDS.DIAPER_PURCHASES, id, 'profileId')).toBe(
			false,
		);
	});

	it('does not convert a disposable product to reusable when any purchase references it', () => {
		const store = setup();
		const original = { isReusable: false, name: 'Cloud', profileId: 'ada' };
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'target', original);
		store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'purchase', {
			diaperProductId: 'target',
		});
		expect(
			saveProduct(
				store,
				{ ...original, id: 'target', isReusable: true },
				'ada',
				true,
			),
		).toBe('has-purchases');
		expect(store.getRow(TABLE_IDS.DIAPER_PRODUCTS, 'target')).toEqual(original);
	});
});
