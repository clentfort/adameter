import type { Row } from 'tinybase';
import type { DiaperProductVisibility } from '@/types/diaper-product-visibility';
import { useCallback, useMemo } from 'react';
import { useStore, useTable } from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { useSelectedProfileId } from './use-selected-profile-id';

const TABLE_ID = TABLE_IDS.DIAPER_PRODUCT_VISIBILITY;

// Derived from both ids, so devices changing it offline edit the same row.
function getVisibilityRowId(profileId: string, productId: string) {
	return `${profileId}:${productId}`;
}

function isHiddenRow(row: Row | undefined) {
	return row?.hidden === true;
}

/** Reads and changes which products are shown for which child. */
export function useDiaperProductVisibility() {
	const store = useStore()!;
	const table = useTable(TABLE_ID, store);

	const isHidden = useCallback(
		(profileId: string, productId: string) =>
			isHiddenRow(table[getVisibilityRowId(profileId, productId)]),
		[table],
	);

	const setHidden = useCallback(
		(profileId: string, productId: string, hidden: boolean) => {
			const row: DiaperProductVisibility = {
				diaperProductId: productId,
				hidden,
				profileId,
			};
			store.setRow(TABLE_ID, getVisibilityRowId(profileId, productId), row);
		},
		[store],
	);

	const removeProduct = useCallback(
		(productId: string) => {
			store.transaction(() => {
				store.forEachRow(TABLE_ID, (rowId) => {
					if (store.getCell(TABLE_ID, rowId, 'diaperProductId') === productId) {
						store.delRow(TABLE_ID, rowId);
					}
				});
			});
		},
		[store],
	);

	return { isHidden, removeProduct, setHidden };
}

/** The products hidden for the selected child. */
export function useHiddenDiaperProductIds(): ReadonlySet<string> {
	const store = useStore()!;
	const table = useTable(TABLE_ID, store);
	const [selectedProfileId] = useSelectedProfileId();

	return useMemo(
		() =>
			new Set(
				Object.values(table)
					.filter(
						(row) => row.profileId === selectedProfileId && isHiddenRow(row),
					)
					.map((row) => String(row.diaperProductId)),
			),
		[selectedProfileId, table],
	);
}
