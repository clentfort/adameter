import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeImportedRow } from '@/lib/tinybase-sync/entity-row-schemas';
import {
	diaperPurchaseFormToDataSchema,
	diaperPurchaseSchema,
} from './diaper-purchase';

describe('diaperPurchaseSchema', () => {
	it('accepts a valid purchase', () => {
		expect(
			diaperPurchaseSchema.safeParse({
				diaperCount: 132,
				diaperProductId: 'pampers',
				id: 'purchase-1',
				purchaseDate: '2026-12-01',
				totalPrice: 39.99,
			}).success,
		).toBe(true);
	});

	it.each([
		['zero diapers', { diaperCount: 0 }],
		['fractional diapers', { diaperCount: 1.5 }],
		['negative price', { totalPrice: -1 }],
		['missing product', { diaperProductId: '' }],
		['timestamp instead of date', { purchaseDate: '2026-12-01T10:00:00Z' }],
	])('rejects %s', (_, override) => {
		expect(
			diaperPurchaseSchema.safeParse({
				diaperCount: 132,
				diaperProductId: 'pampers',
				id: 'purchase-1',
				purchaseDate: '2026-12-01',
				totalPrice: 39.99,
				...override,
			}).success,
		).toBe(false);
	});

	it('sanitizes imported purchase rows', () => {
		expect(
			sanitizeImportedRow(TABLE_IDS.DIAPER_PURCHASES, {
				diaperCount: '44',
				diaperProductId: 'pampers',
				junk: 'x',
				purchaseDate: '2026-12-01',
				totalPrice: '12.5',
			}),
		).toEqual({
			diaperCount: 44,
			diaperProductId: 'pampers',
			purchaseDate: '2026-12-01',
			totalPrice: 12.5,
		});
		expect(
			sanitizeImportedRow(TABLE_IDS.DIAPER_PURCHASES, { diaperCount: 1 }),
		).toBeNull();
	});
});

describe('diaperPurchaseFormToDataSchema', () => {
	it('converts form strings into purchase data', () => {
		expect(
			diaperPurchaseFormToDataSchema.parse({
				diaperCount: '88',
				notes: ' ',
				purchaseDate: '2026-12-01',
				totalPrice: '24.90',
			}),
		).toEqual({
			diaperCount: 88,
			notes: undefined,
			purchaseDate: '2026-12-01',
			totalPrice: 24.9,
		});
	});

	it('rejects an empty price', () => {
		expect(
			diaperPurchaseFormToDataSchema.safeParse({
				diaperCount: '88',
				purchaseDate: '2026-12-01',
				totalPrice: '',
			}).success,
		).toBe(false);
	});
});
