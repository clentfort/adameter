import type { FeedingTimerState } from './feeding-timer';
import { describe, expect, it } from 'vitest';
import { createBottleFeedingSession } from '@/test-utils/factories/feeding-session';
import { IDLE, transitionFeedingTimer } from './feeding-timer';

const RUNNING: FeedingTimerState = {
	feeding: {
		breast: 'left',
		sessionId: 'session-1',
		startTime: '2026-12-08T07:00:00.000Z',
		type: 'breast',
	},
	status: 'running',
};

describe('transitionFeedingTimer', () => {
	it('starts a breastfeed', () => {
		expect(
			transitionFeedingTimer(IDLE, {
				breast: 'left',
				sessionId: 'session-1',
				startTime: '2026-12-08T07:00:00.000Z',
				type: 'start',
			}),
		).toEqual({ save: null, state: RUNNING });
	});

	it('saves the session when stopping', () => {
		expect(
			transitionFeedingTimer(RUNNING, {
				endTime: '2026-12-08T07:10:00.000Z',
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

	it('does not resume a bottle yet', () => {
		expect(
			transitionFeedingTimer(IDLE, {
				session: createBottleFeedingSession(),
				type: 'resume',
			}),
		).toEqual({ save: null, state: IDLE });
	});

	it('ignores events that do not apply', () => {
		const stopWhileIdle = transitionFeedingTimer(IDLE, {
			endTime: '2026-12-08T07:10:00.000Z',
			type: 'stop',
		});
		const startWhileRunning = transitionFeedingTimer(RUNNING, {
			breast: 'right',
			sessionId: 'session-2',
			startTime: '2026-12-08T07:01:00.000Z',
			type: 'start',
		});

		expect(stopWhileIdle).toEqual({ save: null, state: IDLE });
		expect(startWhileRunning.state).toBe(RUNNING);
		expect(startWhileRunning.save).toBeNull();
	});
});
