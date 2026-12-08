import type { Store } from 'tinybase';
import type { Migration } from './types';

// Snapshots, so the migration stays stable when app constants change.
const ACTIVE_SESSIONS_TABLE_ID = 'activeSessions';
const PROFILES_TABLE_ID = 'profiles';
const FEEDING_IN_PROGRESS_VALUE_ID = 'feedingInProgress';

interface LegacyFeedingInProgress {
	breast: 'left' | 'right';
	id?: unknown;
	profileId?: unknown;
	startTime: string;
}

function parseLegacyFeedingInProgress(
	value: unknown,
): LegacyFeedingInProgress | null {
	if (typeof value !== 'string' || value === '') return null;

	let parsed: unknown;
	try {
		parsed = JSON.parse(value);
	} catch {
		return null;
	}

	if (typeof parsed !== 'object' || parsed === null) return null;
	const { breast, startTime } = parsed as Record<string, unknown>;
	if (breast !== 'left' && breast !== 'right') return null;
	if (typeof startTime !== 'string' || startTime === '') return null;

	return parsed as LegacyFeedingInProgress;
}

// Values written before multi-child support have no profile; they can only
// belong to a household with a single child.
function resolveProfileId(
	store: Store,
	feeding: LegacyFeedingInProgress,
): string | null {
	if (typeof feeding.profileId === 'string' && feeding.profileId !== '') {
		return feeding.profileId;
	}
	const profileIds = store.getRowIds(PROFILES_TABLE_ID);
	return profileIds.length === 1 ? profileIds[0] : null;
}

/**
 * The running feeding timer moves from the `feedingInProgress` value into a
 * row of the active sessions table keyed by child. A timer whose child can't
 * be determined is dropped. Legacy values without an id get one derived from
 * the start time, so devices that migrate concurrently write the same row.
 */
export const feedingTimerToActiveSessionsMigration: Migration = {
	description: 'Move the running feeding timer into the active sessions table.',
	id: '2026-12-08-feeding-timer-to-active-sessions',
	migrate(store) {
		if (!store.hasValue(FEEDING_IN_PROGRESS_VALUE_ID)) return false;

		store.transaction(() => {
			const feeding = parseLegacyFeedingInProgress(
				store.getValue(FEEDING_IN_PROGRESS_VALUE_ID),
			);
			const profileId = feeding ? resolveProfileId(store, feeding) : null;

			if (feeding && profileId) {
				const rowId = `feeding:${profileId}`;
				if (!store.hasRow(ACTIVE_SESSIONS_TABLE_ID, rowId)) {
					store.setRow(ACTIVE_SESSIONS_TABLE_ID, rowId, {
						breast: feeding.breast,
						profileId,
						sessionId:
							typeof feeding.id === 'string' && feeding.id !== ''
								? feeding.id
								: `legacy-${feeding.startTime}`,
						startTime: feeding.startTime,
						type: 'breast',
					});
				}
			}

			store.delValue(FEEDING_IN_PROGRESS_VALUE_ID);
		});

		return true;
	},
};
