import type { Row } from 'tinybase';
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
				if (save) upsertFeedingSession(save);
			});
		},
		[profileId, rowId, store, upsertFeedingSession],
	);

	return [state, dispatch] as const;
}
