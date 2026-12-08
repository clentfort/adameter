import type {
	BottleFeedingSession,
	BreastFeedingSession,
} from '../../types/feeding';

let feedingCounter = 0;

function buildEndTime(startTime: string, durationInSeconds: number) {
	return new Date(
		new Date(startTime).getTime() + durationInSeconds * 1000,
	).toISOString();
}

type FeedingSessionOverrides<T> = Partial<T> & {
	// Convenience for tests; sessions only store start and end time.
	durationInSeconds?: number;
};

export function createFeedingSession({
	durationInSeconds = 600,
	...overrides
}: FeedingSessionOverrides<BreastFeedingSession> = {}): BreastFeedingSession {
	feedingCounter += 1;

	const startTime = overrides.startTime ?? '2024-01-01T00:00:00Z';

	return {
		breast: 'left',
		endTime: buildEndTime(startTime, durationInSeconds),
		id: `feeding-${feedingCounter}`,
		startTime,
		type: 'breast',
		...overrides,
	};
}

export function createBottleFeedingSession({
	durationInSeconds = 0,
	...overrides
}: FeedingSessionOverrides<BottleFeedingSession> = {}): BottleFeedingSession {
	feedingCounter += 1;

	const startTime = overrides.startTime ?? '2024-01-01T00:00:00Z';

	return {
		contents: 'breastMilk',
		endTime: buildEndTime(startTime, durationInSeconds),
		id: `feeding-${feedingCounter}`,
		startTime,
		type: 'bottle',
		...overrides,
	};
}

export function createFeedingSessions(
	overrides: Array<FeedingSessionOverrides<BreastFeedingSession>>,
) {
	return overrides.map((override) => createFeedingSession(override));
}
