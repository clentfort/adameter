import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { feedingSessionTypeMigration } from './2026-12-08-feeding-session-type';

const START_TIME = '2025-08-01T10:00:00.000Z';

function createStoreWithFeeding(durationInSeconds: number) {
	const store = createStore();
	store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'feed', {
		breast: 'left',
		durationInSeconds,
		endTime: new Date(
			new Date(START_TIME).getTime() + durationInSeconds * 1000,
		).toISOString(),
		profileId: 'ada',
		startTime: START_TIME,
	});
	return store;
}

describe('feedingSessionTypeMigration', () => {
	it('keeps every legacy feed a breastfeed, however short', () => {
		const store = createStoreWithFeeding(1);

		expect(feedingSessionTypeMigration.migrate(store)).toBe(true);

		expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'feed')).toEqual({
			breast: 'left',
			endTime: '2025-08-01T10:00:01.000Z',
			profileId: 'ada',
			startTime: START_TIME,
			type: 'breast',
		});
	});

	it('derives the end time from the stored duration', () => {
		const store = createStoreWithFeeding(600);
		store.delCell(TABLE_IDS.FEEDING_SESSIONS, 'feed', 'endTime');

		feedingSessionTypeMigration.migrate(store);

		expect(store.getCell(TABLE_IDS.FEEDING_SESSIONS, 'feed', 'endTime')).toBe(
			'2025-08-01T10:10:00.000Z',
		);
	});

	it('only drops the duration of rows that already have a type', () => {
		const store = createStoreWithFeeding(600);
		store.setCell(TABLE_IDS.FEEDING_SESSIONS, 'feed', 'type', 'bottle');
		store.delCell(TABLE_IDS.FEEDING_SESSIONS, 'feed', 'breast');
		store.setCell(TABLE_IDS.FEEDING_SESSIONS, 'feed', 'contents', 'formula');

		feedingSessionTypeMigration.migrate(store);

		expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'feed')).toEqual({
			contents: 'formula',
			endTime: '2025-08-01T10:10:00.000Z',
			profileId: 'ada',
			startTime: START_TIME,
			type: 'bottle',
		});
	});

	it('is idempotent', () => {
		const store = createStoreWithFeeding(2);

		feedingSessionTypeMigration.migrate(store);

		expect(feedingSessionTypeMigration.migrate(store)).toBe(false);
	});
});
