import type { Cell } from 'tinybase';
import type { Migration } from 'tinybase-schema-migrations';
import { format } from 'date-fns';

// Copied from the app so this migration keeps working when the app changes.
const TABLE_IDS = {
	DIAPER_CHANGES: 'diaperChanges',
	DIAPER_PRODUCTS: 'diaperProducts',
	DIAPER_PURCHASES: 'diaperPurchases',
} as const;

/** Reads a number cell that older versions or CSV imports stored as text. */
function readNumber(cell: Cell | undefined): number | undefined {
	if (typeof cell === 'number') return cell;
	if (typeof cell !== 'string' || cell.trim().length === 0) return undefined;
	return Number(cell.trim());
}

function readTimestamp(cell: Cell | undefined): number | undefined {
	if (typeof cell !== 'string' || cell.length === 0) return undefined;
	const time = Date.parse(cell);
	return Number.isFinite(time) ? time : undefined;
}

function getEstimatedPurchaseId(productId: string): string {
	return `estimated-${productId}`;
}

/**
 * Disposable diaper products had a manual cost per diaper. Costs now come
 * from purchases, so each product with logged changes gets one estimated
 * purchase covering all of them.
 */
export const diaperCostsToPurchases: Migration = {
	createdAt: '2026-12-09',
	migrate: (store) => {
		const changesByProduct = new Map<string, number[]>();
		store.forEachRow(TABLE_IDS.DIAPER_CHANGES, (changeId) => {
			const productId = store.getCell(
				TABLE_IDS.DIAPER_CHANGES,
				changeId,
				'diaperProductId',
			);
			const time = readTimestamp(
				store.getCell(TABLE_IDS.DIAPER_CHANGES, changeId, 'timestamp'),
			);
			if (typeof productId !== 'string' || time === undefined) return;
			changesByProduct.set(productId, [
				...(changesByProduct.get(productId) ?? []),
				time,
			]);
		});

		store.forEachRow(TABLE_IDS.DIAPER_PRODUCTS, (productId) => {
			const product = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, productId);
			if (product.isReusable === true) return;

			const cost = readNumber(product.costPerDiaper);
			const times = changesByProduct.get(productId) ?? [];
			if (cost === undefined || !Number.isFinite(cost) || cost <= 0) return;
			if (times.length === 0) return;

			const purchaseId = getEstimatedPurchaseId(productId);
			// Never overwrite a purchase that was already created and maybe edited.
			if (!store.hasRow(TABLE_IDS.DIAPER_PURCHASES, purchaseId)) {
				store.setRow(TABLE_IDS.DIAPER_PURCHASES, purchaseId, {
					diaperCount: times.length,
					diaperProductId: productId,
					isEstimated: true,
					purchaseDate: format(new Date(Math.min(...times)), 'yyyy-MM-dd'),
					totalPrice: Math.round(cost * times.length * 100) / 100,
					...(typeof product.profileId === 'string' &&
					product.profileId.length > 0
						? { profileId: product.profileId }
						: {}),
				});
			}
			store.delCell(TABLE_IDS.DIAPER_PRODUCTS, productId, 'costPerDiaper');
		});
	},
	name: 'Diaper costs to purchases',
	tables: [
		TABLE_IDS.DIAPER_CHANGES,
		TABLE_IDS.DIAPER_PRODUCTS,
		TABLE_IDS.DIAPER_PURCHASES,
	],
	version: 1,
};
