import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { feedingTimerToActiveSessionsMigration } from './2026-12-08-feeding-timer-to-active-sessions';

const START_TIME = '2026-12-08T07:00:00.000Z';

function createStoreWithTimer(feeding: Record<string, string>) {
	const store = createStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setValue('feedingInProgress', JSON.stringify(feeding));
	return store;
}

describe('feedingTimerToActiveSessionsMigration', () => {
	it('moves the running timer into the row of its child', () => {
		const store = createStoreWithTimer({
			breast: 'right',
			id: 'session-1',
			profileId: 'ada',
			startTime: START_TIME,
		});

		expect(feedingTimerToActiveSessionsMigration.migrate(store)).toBe(true);

		expect(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada')).toEqual({
			breast: 'right',
			profileId: 'ada',
			sessionId: 'session-1',
			startTime: START_TIME,
			type: 'breast',
		});
		expect(store.hasValue('feedingInProgress')).toBe(false);
	});

	it('assigns a legacy timer to the only child and derives its id', () => {
		const store = createStoreWithTimer({
			breast: 'left',
			startTime: START_TIME,
		});

		feedingTimerToActiveSessionsMigration.migrate(store);

		expect(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada')).toEqual({
			breast: 'left',
			profileId: 'ada',
			sessionId: `legacy-${START_TIME}`,
			startTime: START_TIME,
			type: 'breast',
		});
	});

	it('drops a timer whose child is unknown', () => {
		const store = createStoreWithTimer({
			breast: 'left',
			startTime: START_TIME,
		});
		store.setRow(TABLE_IDS.PROFILES, 'noam', { name: 'Noam' });

		feedingTimerToActiveSessionsMigration.migrate(store);

		expect(store.getRowCount(TABLE_IDS.ACTIVE_SESSIONS)).toBe(0);
		expect(store.hasValue('feedingInProgress')).toBe(false);
	});

	it('keeps a timer another device already moved and is idempotent', () => {
		const store = createStoreWithTimer({
			breast: 'left',
			id: 'session-1',
			profileId: 'ada',
			startTime: START_TIME,
		});
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada', {
			breast: 'right',
			profileId: 'ada',
			sessionId: 'session-2',
			startTime: START_TIME,
			type: 'breast',
		});

		feedingTimerToActiveSessionsMigration.migrate(store);

		expect(
			store.getCell(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada', 'sessionId'),
		).toBe('session-2');
		expect(feedingTimerToActiveSessionsMigration.migrate(store)).toBe(false);
	});
});
