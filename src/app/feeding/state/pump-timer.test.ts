import type { RunningPump } from '@/types/active-session';
import type { PumpTimerState } from './pump-timer';
import { describe, expect, it } from 'vitest';
import { PUMP_IDLE, transitionPumpTimer } from './pump-timer';

const PUMP: RunningPump = {
	sessionId: 'pump-1',
	side: 'left',
	startTime: '2026-12-09T07:00:00.000Z',
};

const RUNNING: PumpTimerState = { pump: PUMP, status: 'running' };

describe('transitionPumpTimer', () => {
	it('starts pumping', () => {
		expect(
			transitionPumpTimer(PUMP_IDLE, { pump: PUMP, type: 'start' }),
		).toEqual({ save: null, state: RUNNING });
	});

	it('saves the session when stopped', () => {
		expect(
			transitionPumpTimer(RUNNING, {
				endTime: '2026-12-09T07:15:00.000Z',
				type: 'stop',
			}),
		).toEqual({
			save: {
				endTime: '2026-12-09T07:15:00.000Z',
				id: 'pump-1',
				side: 'left',
				startTime: '2026-12-09T07:00:00.000Z',
			},
			state: PUMP_IDLE,
		});
	});

	it('saves a session entered by hand', () => {
		const session = {
			amount: 60,
			endTime: '2026-12-09T07:20:00.000Z',
			id: 'pump-1',
			side: 'left' as const,
			startTime: '2026-12-09T07:00:00.000Z',
		};

		expect(transitionPumpTimer(RUNNING, { session, type: 'finish' })).toEqual({
			save: session,
			state: PUMP_IDLE,
		});
	});

	it('continues a stopped session when resumed', () => {
		expect(
			transitionPumpTimer(PUMP_IDLE, {
				session: {
					amount: 40,
					endTime: '2026-12-09T07:10:00.000Z',
					id: 'pump-1',
					side: 'left',
					startTime: '2026-12-09T07:00:00.000Z',
				},
				type: 'resume',
			}),
		).toEqual({ save: null, state: RUNNING });
	});

	it('ignores a second start while pumping', () => {
		const other = { ...PUMP, sessionId: 'pump-2' };

		expect(
			transitionPumpTimer(RUNNING, { pump: other, type: 'start' }),
		).toEqual({ save: null, state: RUNNING });
	});

	it('ignores stop when idle', () => {
		expect(
			transitionPumpTimer(PUMP_IDLE, {
				endTime: '2026-12-09T07:15:00.000Z',
				type: 'stop',
			}),
		).toEqual({ save: null, state: PUMP_IDLE });
	});
});
