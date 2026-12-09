import type {
	BottleContents,
	BreastFeedingSession,
	FeedingSession,
} from '@/types/feeding';
import { useMemo } from 'react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeFeedingSessionForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { feedingSessionSchema, isBreastFeedingSession } from '@/types/feeding';
import { createEntityHooks, createRowParser } from './create-entity-hooks';

const toFeedingSession = createRowParser(
	feedingSessionSchema,
	'feeding session',
);

const feedingSessionHooks = createEntityHooks<FeedingSession>({
	sanitize: sanitizeFeedingSessionForStore,
	tableId: TABLE_IDS.FEEDING_SESSIONS,
	toEntity: toFeedingSession,
});

export const useUpsertFeedingSession = feedingSessionHooks.useUpsert;
export const useRemoveFeedingSession = feedingSessionHooks.useRemove;
export const useFeedingSession = feedingSessionHooks.useOne;
export const useFeedingSessionsSnapshot = feedingSessionHooks.useSnapshot;

export function useLatestFeedingSessionRecord(): FeedingSession | undefined {
	const feedingSessions = useFeedingSessionsSnapshot();

	return useMemo(() => getLatest(feedingSessions), [feedingSessions]);
}

function getLatest<T extends FeedingSession>(sessions: readonly T[]) {
	return sessions.reduce<T | undefined>(
		(latest, session) =>
			!latest || session.endTime > latest.endTime ? session : latest,
		undefined,
	);
}

export function useLatestBreastFeedingSession():
	BreastFeedingSession | undefined {
	const feedingSessions = useFeedingSessionsSnapshot();

	return useMemo(
		() => getLatest(feedingSessions.filter(isBreastFeedingSession)),
		[feedingSessions],
	);
}

/**
 * What the latest bottle contained, to preselect it for the next one.
 */
export function useLastBottleContents(): BottleContents {
	const feedingSessions = useFeedingSessionsSnapshot();

	return useMemo(() => {
		const latestBottle = getLatest(
			feedingSessions.filter((session) => session.type === 'bottle'),
		);
		return latestBottle && latestBottle.type === 'bottle'
			? latestBottle.contents
			: 'unspecified';
	}, [feedingSessions]);
}
