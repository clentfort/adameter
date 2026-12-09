import type { Migration } from 'tinybase-schema-migrations';
import { readNumber, readTimestamp } from './cells';

// Copied from the app so this migration keeps working when the app changes.
const TABLE_IDS = {
	FEEDING_SESSIONS: 'feedingSessions',
} as const;

/**
 * Feeding sessions used to be breastfeeds only, without a `type`, and stored
 * their duration in `durationInSeconds`. Now every session has a type and
 * its duration is `endTime - startTime`.
 */
export const feedingSessionType: Migration = {
	createdAt: '2026-12-09',
	migrate: (store) => {
		const table = TABLE_IDS.FEEDING_SESSIONS;

		store.forEachRow(table, (sessionId) => {
			const session = store.getRow(table, sessionId);

			if (session.type === undefined) {
				store.setCell(table, sessionId, 'type', 'breast');

				const startTime = readTimestamp(session.startTime);
				const duration = readNumber(session.durationInSeconds);
				if (
					startTime !== undefined &&
					duration !== undefined &&
					Number.isFinite(duration)
				) {
					store.setCell(
						table,
						sessionId,
						'endTime',
						new Date(startTime + duration * 1000).toISOString(),
					);
				} else if (
					session.endTime === undefined &&
					typeof session.startTime === 'string'
				) {
					// No duration was recorded.
					store.setCell(table, sessionId, 'endTime', session.startTime);
				}
			}

			store.delCell(table, sessionId, 'durationInSeconds');
		});
	},
	name: 'Feeding session type',
	tables: [TABLE_IDS.FEEDING_SESSIONS],
	version: 3,
};
