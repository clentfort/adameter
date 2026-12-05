import type { Migration } from './types';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';

export function getEstimatedPurchaseId(productId: string): string {
	return `estimated-${productId}`;
}

interface ProductUsage {
	count: number;
	firstTimestamp: string;
}

function getUsageByProductId(
	store: Parameters<Migration['migrate']>[0],
): Map<string, ProductUsage> {
	const usageByProductId = new Map<string, ProductUsage>();

	store.forEachRow(TABLE_IDS.DIAPER_CHANGES, (rowId) => {
		const productId = store.getCell(
			TABLE_IDS.DIAPER_CHANGES,
			rowId,
			'diaperProductId',
		);
		const timestamp = store.getCell(
			TABLE_IDS.DIAPER_CHANGES,
			rowId,
			'timestamp',
		);
		if (typeof productId !== 'string' || typeof timestamp !== 'string') return;
		if (Number.isNaN(new Date(timestamp).getTime())) return;

		const usage = usageByProductId.get(productId);
		if (!usage) {
			usageByProductId.set(productId, { count: 1, firstTimestamp: timestamp });
			return;
		}

		usage.count++;
		if (new Date(timestamp) < new Date(usage.firstTimestamp)) {
			usage.firstTimestamp = timestamp;
		}
	});

	return usageByProductId;
}

/**
 * Disposable products used to have a manual cost per diaper. Their cost now
 * comes from logged purchases, so the manual cost becomes one estimated
 * purchase weighted by the number of changes already logged with the product.
 *
 * The purchase id is derived from the product id so devices that run this
 * migration concurrently write the same row instead of duplicates.
 * Products without logged changes are left untouched: any made-up diaper
 * count would distort the average once real purchases are added.
 */
export const diaperCostsToPurchasesMigration: Migration = {
	description:
		'Convert manual disposable diaper costs into estimated purchases.',
	id: '2026-12-05-diaper-costs-to-purchases',
	migrate(store) {
		let hasChanges = false;

		store.transaction(() => {
			const usageByProductId = getUsageByProductId(store);

			store.forEachRow(TABLE_IDS.DIAPER_PRODUCTS, (productId) => {
				const product = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, productId);
				if (product.isReusable === true) return;

				const cost = product.costPerDiaper;
				if (typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0)
					return;

				const usage = usageByProductId.get(productId);
				if (!usage) return;

				store.setRow(
					TABLE_IDS.DIAPER_PURCHASES,
					getEstimatedPurchaseId(productId),
					{
						diaperCount: usage.count,
						diaperProductId: productId,
						isEstimated: true,
						purchaseDate: dateToDateInputValue(usage.firstTimestamp),
						totalPrice: Math.round(cost * usage.count * 100) / 100,
						...(typeof product.profileId === 'string'
							? { profileId: product.profileId }
							: {}),
					},
				);
				store.delCell(TABLE_IDS.DIAPER_PRODUCTS, productId, 'costPerDiaper');
				hasChanges = true;
			});
		});

		return hasChanges;
	},
};
