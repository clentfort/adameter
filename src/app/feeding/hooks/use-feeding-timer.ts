import type { Row, Store } from 'tinybase';
import type { FeedingSession } from '@/types/feeding';
import type {
	FeedingTimerEvent,
	FeedingTimerState,
} from '../state/feeding-timer';
import { useCallback, useMemo } from 'react';
import { useRow, useStore } from 'tinybase/ui-react';
import { useUpsertFeedingSession } from '@/hooks/use-feeding-sessions';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	getFeedingTimerRowId,
	runningFeedingSchema,
} from '@/types/active-session';
import { feedingSessionSchema } from '@/types/feeding';
import { IDLE, transitionFeedingTimer } from '../state/feeding-timer';

function toFeedingTimerState(row: Row): FeedingTimerState {
	if (Object.keys(row).length === 0) return IDLE;

	const result = runningFeedingSchema.safeParse(row);
	if (!result.success) {
		// eslint-disable-next-line no-console
		console.warn('Invalid running feeding:', result.error.issues);
		return IDLE;
	}

	return { feeding: result.data, status: 'running' };
}

/**
 * A resumed feed is saved again under its id; it keeps what was added after
 * it was first saved, like notes or the amount of a bottle.
 */
function withSavedDetails(
	store: Store,
	session: FeedingSession,
): FeedingSession {
	const row = store.getRow(TABLE_IDS.FEEDING_SESSIONS, session.id);
	if (Object.keys(row).length === 0) return session;

	const saved = feedingSessionSchema.safeParse({ ...row, id: session.id });
	if (!saved.success || saved.data.type !== session.type) return session;

	return { ...saved.data, ...session } as FeedingSession;
}

/**
 * The feeding timer of the selected child, persisted in the active sessions
 * table so it survives reloads and is shared with other devices.
 */
export function useFeedingTimer() {
	const store = useStore()!;
	const [profileId] = useSelectedProfileId();
	const rowId = getFeedingTimerRowId(profileId);
	const row = useRow(TABLE_IDS.ACTIVE_SESSIONS, rowId, store);
	const upsertFeedingSession = useUpsertFeedingSession();

	const state = useMemo(() => toFeedingTimerState(row), [row]);

	const dispatch = useCallback(
		(event: FeedingTimerEvent) => {
			// Read the latest state from the store, not from the last render.
			const current = toFeedingTimerState(
				store.getRow(TABLE_IDS.ACTIVE_SESSIONS, rowId),
			);
			const { save, state: next } = transitionFeedingTimer(current, event);
			if (next === current && !save) return;

			store.transaction(() => {
				if (next.status === 'running') {
					store.setRow(TABLE_IDS.ACTIVE_SESSIONS, rowId, {
						...next.feeding,
						profileId,
					});
				} else {
					store.delRow(TABLE_IDS.ACTIVE_SESSIONS, rowId);
				}
				if (save) upsertFeedingSession(withSavedDetails(store, save));
			});
		},
		[profileId, rowId, store, upsertFeedingSession],
	);

	return [state, dispatch] as const;
}
