import type { Cell } from 'tinybase';
import type { Migration } from './types';

// Snapshot, so the migration stays stable when app constants change.
const FEEDING_SESSIONS_TABLE_ID = 'feedingSessions';

type FeedingSessionRow = Record<string, unknown>;

function getLegacyDurationInSeconds(row: FeedingSessionRow): number | null {
	if (typeof row.durationInSeconds === 'number') {
		return row.durationInSeconds;
	}
	if (typeof row.startTime !== 'string' || typeof row.endTime !== 'string') {
		return null;
	}
	return (
		(new Date(row.endTime).getTime() - new Date(row.startTime).getTime()) / 1000
	);
}

/**
 * Converts a feeding session row from before bottle feeding existed into a
 * breastfeed. Bottles logged as very short breastfeeds can't be told apart
 * reliably, so they stay breastfeeds. Rows that already have a type only
 * lose the duration, which is now derived from start and end. Pure, so
 * importing an old backup converts rows the same way.
 */
export function toTypedFeedingSessionRow(
	row: FeedingSessionRow,
): FeedingSessionRow {
	const { durationInSeconds: _durationInSeconds, ...rest } = row;
	if (typeof row.type === 'string') {
		return rest;
	}

	const durationInSeconds = getLegacyDurationInSeconds(row);
	if (durationInSeconds === null || typeof row.startTime !== 'string') {
		return rest;
	}

	return {
		...rest,
		endTime: new Date(
			new Date(row.startTime).getTime() + durationInSeconds * 1000,
		).toISOString(),
		type: 'breast',
	};
}

/**
 * Feeding sessions get a required `type` so bottle feeds can be told apart
 * from breastfeeds, and the stored duration is dropped in favour of start
 * and end time. Only changed cells are written, so concurrent runs on several
 * devices converge.
 */
export const feedingSessionTypeMigration: Migration = {
	description: 'Add a type to feeding sessions and drop the stored duration.',
	id: '2026-12-08-feeding-session-type',
	migrate(store) {
		let hasChanges = false;

		store.transaction(() => {
			store.forEachRow(FEEDING_SESSIONS_TABLE_ID, (rowId) => {
				const row = store.getRow(FEEDING_SESSIONS_TABLE_ID, rowId);
				const typedRow = toTypedFeedingSessionRow(row);

				for (const cellId of Object.keys(row)) {
					if (cellId in typedRow) continue;
					store.delCell(FEEDING_SESSIONS_TABLE_ID, rowId, cellId);
					hasChanges = true;
				}

				for (const [cellId, cell] of Object.entries(typedRow)) {
					if (row[cellId] === cell) continue;
					store.setCell(FEEDING_SESSIONS_TABLE_ID, rowId, cellId, cell as Cell);
					hasChanges = true;
				}
			});
		});

		return hasChanges;
	},
};
