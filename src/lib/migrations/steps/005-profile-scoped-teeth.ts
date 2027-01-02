import type { Migration } from 'tinybase-schema-migrations';

// Frozen here so the migration keeps working when the app changes.
const TABLE_ID = 'teething';

function getToothRowId(profileId: string, toothId: number): string {
	return `tooth:${profileId}:${toothId}`;
}

export const profileScopedTeeth: Migration = {
	createdAt: '2027-01-02',
	migrate: (store, trackRowSource) => {
		// The numeric legacy keys sort first. Use a fixed order in case an older
		// import contains more than one noncanonical key for the same tooth.
		for (const rowId of store.getRowIds(TABLE_ID).sort()) {
			const row = store.getRow(TABLE_ID, rowId);
			const { profileId } = row;
			// An offline legacy write can change the owner without rewriting the
			// unchanged toothId cell, which was tombstoned by the first upgrade.
			const rawToothId =
				row.toothId ?? (/^[5-8][1-5]$/.test(rowId) ? rowId : undefined);
			const toothId =
				typeof rawToothId === 'string' && rawToothId.trim()
					? Number(rawToothId)
					: rawToothId;
			if (
				typeof profileId !== 'string' ||
				!profileId ||
				typeof toothId !== 'number' ||
				!Number.isSafeInteger(toothId)
			) {
				continue;
			}

			const id = getToothRowId(profileId, toothId);
			if (id === rowId) continue;
			// Prefer the scoped record on a collision, including a cleared tooth:
			// a late write from an old device must not undo newer-app edits.
			if (!store.hasRow(TABLE_ID, id)) {
				store.setRow(TABLE_ID, id, { ...row, toothId });
				trackRowSource?.(TABLE_ID, id, rowId);
			}
			store.delRow(TABLE_ID, rowId);
		}
	},
	name: 'Scope teeth to child profiles',
	tables: [TABLE_ID],
	version: 5,
};
