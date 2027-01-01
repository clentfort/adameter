import { createStore } from 'tinybase';
import { describe, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	deleteUnusedProduct,
	looksLikeSameProduct,
	mergeProducts,
	saveProduct,
	savePurchase,
} from './diaper-settings-data';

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
	selectedProfileId: 'ada',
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

	it('rejects a new product whose name another household product already uses', () => {
		const store = setup();
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'other', {
			isReusable: false,
			name: 'CLOUD plus',
			profileId: 'ben',
		});
		expect(savePurchase(store, draft, newProduct)).toBe('duplicate');
		expect(store.getRowIds(TABLE_IDS.DIAPER_PRODUCTS)).toEqual(['other']);
	});

	it('logs a new receipt for an existing product under that product’s profile', () => {
		const store = setup();
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'target', {
			isReusable: false,
			name: 'Cloud',
			profileId: 'ben',
		});
		expect(
			savePurchase(store, draft, { mode: 'add', selectedProfileId: 'ada' }),
		).toBeUndefined();
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'purchase')).toMatchObject({
			diaperProductId: 'target',
			profileId: 'ben',
		});
	});

	it('keeps id, device and estimate when correcting a receipt to another owner’s product', () => {
		const store = setup();
		const original = {
			...draft,
			diaperProductId: 'original',
			profileId: 'ada',
		};
		const { id, ...row } = original;
		store.setRow(TABLE_IDS.DIAPER_PURCHASES, id, {
			...row,
			deviceId: 'other-device',
			isEstimated: true,
		});
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'target', {
			isReusable: false,
			name: 'Cloud',
			profileId: 'ben',
		});
		expect(
			savePurchase(
				store,
				{ ...original, diaperProductId: 'target', totalPrice: 7 },
				{ mode: 'edit', original },
			),
		).toBeUndefined();
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, id)).toEqual({
			...row,
			deviceId: 'other-device',
			diaperProductId: 'target',
			isEstimated: true,
			profileId: 'ben',
			totalPrice: 7,
		});
	});

	it.each([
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

const product = (name: string, isReusable = false) => ({
	id: name,
	isReusable,
	name,
});

function setupTypo() {
	const store = setup();
	store.setTables({
		...store.getTables(),
		[TABLE_IDS.DIAPER_CHANGES]: {
			change: { diaperProductId: 'typo', profileId: 'ben' },
			other: { diaperProductId: 'right', profileId: 'ada' },
		},
		[TABLE_IDS.DIAPER_PRODUCTS]: {
			cloth: { isReusable: true, name: 'Cloth' },
			right: { isReusable: false, name: 'Pampers', profileId: 'ada' },
			typo: { isReusable: false, name: 'Pamper', profileId: 'ben' },
		},
		[TABLE_IDS.DIAPER_PURCHASES]: {
			receipt: {
				diaperCount: 20,
				diaperProductId: 'typo',
				isEstimated: true,
				profileId: 'ben',
				purchaseDate: '2026-03-16',
				totalPrice: 5,
			},
		},
	});
	return store;
}

describe('cleaning up products', () => {
	it.each([
		['Pamper Size 1', 'Pampers Size 1', true],
		['Pampers  size 1', 'pampers Size 1', true],
		['Pampers Size 1', 'Pampers Size 6', false],
		['Pampers Size 1', 'Pampers Size 11', false],
		['Pampers', 'Pampers 2', false],
		['Lillydoo', 'Pampers', false],
	])('compares %s with %s', (a, b, expected) => {
		expect(looksLikeSameProduct(product(a), product(b))).toBe(expected);
	});

	it('never confuses cloth with disposables', () => {
		expect(
			looksLikeSameProduct(product('Cotton', true), product('Cotton')),
		).toBe(false);
	});

	it('moves purchases and changes to the kept product and can undo it', () => {
		const store = setupTypo();
		const before = store.getTables();
		const undo = mergeProducts(store, 'typo', 'right');

		expect(store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, 'typo')).toBe(false);
		// The child who wore it stays; only the product changes.
		expect(store.getRow(TABLE_IDS.DIAPER_CHANGES, 'change')).toEqual({
			diaperProductId: 'right',
			profileId: 'ben',
		});
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'receipt')).toMatchObject({
			diaperProductId: 'right',
			isEstimated: true,
			profileId: 'ada',
			totalPrice: 5,
		});

		undo!();
		expect(store.getTables()).toEqual(before);
	});

	it('leaves later edits alone when undoing', () => {
		const store = setupTypo();
		const undo = mergeProducts(store, 'typo', 'right');
		store.setCell(
			TABLE_IDS.DIAPER_CHANGES,
			'change',
			'diaperProductId',
			'cloth',
		);
		store.delRow(TABLE_IDS.DIAPER_PURCHASES, 'receipt');
		undo!();
		expect(
			store.getCell(TABLE_IDS.DIAPER_CHANGES, 'change', 'diaperProductId'),
		).toBe('cloth');
		expect(store.hasRow(TABLE_IDS.DIAPER_PURCHASES, 'receipt')).toBe(false);
	});

	it('refuses to merge different kinds and to delete what is in use', () => {
		const store = setupTypo();
		const before = store.getTables();
		expect(mergeProducts(store, 'typo', 'cloth')).toBeUndefined();
		expect(mergeProducts(store, 'typo', 'typo')).toBeUndefined();
		expect(mergeProducts(store, 'gone', 'right')).toBeUndefined();
		expect(deleteUnusedProduct(store, 'typo')).toBeUndefined();
		expect(store.getTables()).toEqual(before);
		deleteUnusedProduct(store, 'cloth')!();
		expect(store.getTables()).toEqual(before);
	});
});
