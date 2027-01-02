import type { RunningFeeding } from '@/types/active-session';
import type { FeedingTimerState } from './feeding-timer';
import { describe, expect, it } from 'vitest';
import { IDLE, transitionFeedingTimer } from './feeding-timer';

const BREASTFEED: RunningFeeding = {
	breast: 'left',
	sessionId: 'session-1',
	startTime: '2026-12-08T07:00:00.000Z',
	type: 'breast',
};

const BOTTLE: RunningFeeding = {
	contents: 'breastMilk',
	sessionId: 'bottle-1',
	startTime: '2026-12-08T07:00:00.000Z',
	type: 'bottle',
};

const RUNNING: FeedingTimerState = { feeding: BREASTFEED, status: 'running' };
const RUNNING_BOTTLE: FeedingTimerState = {
	feeding: BOTTLE,
	status: 'running',
};

describe('transitionFeedingTimer', () => {
	it('starts a feed', () => {
		expect(
			transitionFeedingTimer(IDLE, { feeding: BREASTFEED, type: 'start' }),
		).toEqual({ save: null, state: RUNNING });
	});

	it('saves the session when stopping', () => {
		expect(
			transitionFeedingTimer(RUNNING, {
				endTime: '2026-12-08T07:10:00.000Z',
				sessionId: BREASTFEED.sessionId,
				type: 'stop',
			}),
		).toEqual({
			save: {
				breast: 'left',
				endTime: '2026-12-08T07:10:00.000Z',
				id: 'session-1',
				startTime: '2026-12-08T07:00:00.000Z',
				type: 'breast',
			},
			state: IDLE,
		});
	});

	it('saves a bottle with its contents when stopping', () => {
		expect(
			transitionFeedingTimer(RUNNING_BOTTLE, {
				endTime: '2026-12-08T07:10:00.000Z',
				sessionId: BOTTLE.sessionId,
				type: 'stop',
			}).save,
		).toEqual({
			contents: 'breastMilk',
			endTime: '2026-12-08T07:10:00.000Z',
			id: 'bottle-1',
			startTime: '2026-12-08T07:00:00.000Z',
			type: 'bottle',
		});
	});

	it('resumes a saved breastfeed under its id', () => {
		expect(
			transitionFeedingTimer(IDLE, {
				session: {
					breast: 'left',
					endTime: '2026-12-08T07:05:00.000Z',
					id: 'session-1',
					startTime: '2026-12-08T07:00:00.000Z',
					type: 'breast',
				},
				type: 'resume',
			}).state,
		).toEqual(RUNNING);
	});

	it('resumes a saved bottle under its id', () => {
		expect(
			transitionFeedingTimer(IDLE, {
				session: {
					amount: 90,
					contents: 'breastMilk',
					endTime: '2026-12-08T07:00:00.000Z',
					id: 'bottle-1',
					startTime: '2026-12-08T07:00:00.000Z',
					type: 'bottle',
				},
				type: 'resume',
			}).state,
		).toEqual(RUNNING_BOTTLE);
	});

	it('leaves a replacement timer alone when a stop targets the previous feed', () => {
		expect(
			transitionFeedingTimer(RUNNING, {
				endTime: '2026-12-08T07:10:00.000Z',
				sessionId: 'old-feed',
				type: 'stop',
			}),
		).toEqual({ save: null, state: RUNNING });
	});

	it('ignores events that do not apply', () => {
		const stopWhileIdle = transitionFeedingTimer(IDLE, {
			endTime: '2026-12-08T07:10:00.000Z',
			sessionId: BREASTFEED.sessionId,
			type: 'stop',
		});
		const startWhileRunning = transitionFeedingTimer(RUNNING, {
			feeding: BOTTLE,
			type: 'start',
		});

		expect(stopWhileIdle).toEqual({ save: null, state: IDLE });
		expect(startWhileRunning.state).toBe(RUNNING);
		expect(startWhileRunning.save).toBeNull();
	});
});
