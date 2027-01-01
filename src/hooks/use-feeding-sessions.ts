import type {
	BottleContents,
	BreastFeedingSession,
	FeedingSession,
} from '@/types/feeding';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeFeedingSessionForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { feedingSessionSchema } from '@/types/feeding';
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
export function useUpsertFeedingSessionForProfile() {
	return feedingSessionHooks.useUpsertForProfile('trackFeeding');
}
export const useRemoveFeedingSession = feedingSessionHooks.useRemove;
export const useFeedingSession = feedingSessionHooks.useOne;
export const useFeedingSessionsSnapshot = feedingSessionHooks.useSnapshot;

export function useGetLatestFeedingSessionForProfile() {
	return feedingSessionHooks.useGetLatestForProfile('endTime');
}

export function useLatestFeedingSessionRecord(
	profileId?: string | null,
): FeedingSession | undefined {
	return feedingSessionHooks.useLatest(
		'endTime',
		undefined,
		undefined,
		profileId,
	);
}

export function useLatestBreastFeedingSession():
	BreastFeedingSession | undefined {
	const session = feedingSessionHooks.useLatest('endTime', 'type', 'breast');
	return session?.type === 'breast' ? session : undefined;
}

export function useLastBottleContents(
	profileId?: string | null,
): BottleContents {
	const session = feedingSessionHooks.useLatest(
		'endTime',
		'type',
		'bottle',
		profileId,
	);
	return session?.type === 'bottle' ? session.contents : 'unspecified';
}
