import type { Migration } from 'tinybase-schema-migrations';

// Copied from the app so this migration keeps working when the app changes.
const TABLE_IDS = {
	DIAPER_PRODUCTS: 'diaperProducts',
	DIAPER_PURCHASES: 'diaperPurchases',
} as const;

/**
 * Diaper products and purchases used to belong to one child. Now they belong
 * to the household. Which child used to own them is not kept as a preference:
 * the profiles a device knows may differ from those of other devices, so
 * hiding products from siblings here would not be deterministic.
 */
export const householdDiaperProducts: Migration = {
	createdAt: '2026-12-31',
	migrate: (store) => {
		for (const tableId of Object.values(TABLE_IDS)) {
			store.forEachRow(tableId, (rowId) => {
				store.delCell(tableId, rowId, 'profileId');
			});
		}
	},
	name: 'Household diaper products',
	tables: Object.values(TABLE_IDS),
	version: 5,
};
