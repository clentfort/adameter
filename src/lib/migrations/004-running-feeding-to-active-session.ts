import type { Migration } from 'tinybase-schema-migrations';
import { z } from 'zod';

// Copied from the app so this migration keeps working when the app changes.
const TABLE_IDS = {
	ACTIVE_SESSIONS: 'activeSessions',
	PROFILES: 'profiles',
} as const;

function getFeedingTimerRowId(profileId: string): string {
	return `feeding:${profileId}`;
}

export const LEGACY_FEEDING_IN_PROGRESS_VALUE = 'feedingInProgress';

const legacyFeedingInProgressSchema = z.object({
	breast: z.enum(['left', 'right']),
	id: z.string().min(1).optional(),
	profileId: z.string().min(1).optional(),
	startTime: z.string().min(1),
});

function parseLegacyFeeding(value: unknown) {
	if (typeof value !== 'string') return undefined;
	try {
		const result = legacyFeedingInProgressSchema.safeParse(JSON.parse(value));
		return result.success ? result.data : undefined;
	} catch {
		// Invalid JSON is dropped like any other unusable timer.
		return undefined;
	}
}

/**
 * A running feed used to be a JSON string in the `feedingInProgress` value.
 * Running timers now live in the active sessions table, one per child.
 */
export const runningFeedingToActiveSession: Migration = {
	createdAt: '2026-12-09',
	migrate: (store) => {
		const value = store.getValue(LEGACY_FEEDING_IN_PROGRESS_VALUE);
		if (value === undefined) return;
		store.delValue(LEGACY_FEEDING_IN_PROGRESS_VALUE);

		const feeding = parseLegacyFeeding(value);
		if (!feeding) return;

		const profileIds = store.getRowIds(TABLE_IDS.PROFILES);
		const profileId =
			feeding.profileId ??
			(profileIds.length === 1 ? profileIds[0] : undefined);
		if (!profileId) return;

		const rowId = getFeedingTimerRowId(profileId);
		if (store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, rowId)) return;

		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, rowId, {
			breast: feeding.breast,
			profileId,
			// Derived from the start time so every device creates the same id.
			sessionId: feeding.id ?? `feeding-${feeding.startTime}`,
			startTime: feeding.startTime,
			type: 'breast',
		});
	},
	name: 'Running feeding to active session',
	tables: [TABLE_IDS.ACTIVE_SESSIONS, TABLE_IDS.PROFILES],
	values: [LEGACY_FEEDING_IN_PROGRESS_VALUE],
	version: 4,
};
