import type { RunningPump } from '@/types/active-session';
import type { PumpingSession } from '@/types/pumping';

export type PumpTimerState =
	{ pump: RunningPump; status: 'running' } | { status: 'idle' };

export type PumpTimerEvent =
	| { endTime: string; type: 'stop' }
	| { pump: RunningPump; type: 'start' }
	| { session: PumpingSession; type: 'resume' }
	| { session: PumpingSession; type: 'finish' };

export interface PumpTimerTransition {
	save: PumpingSession | null; // The session to persist with the transition.
	state: PumpTimerState;
}

export const PUMP_IDLE: PumpTimerState = { status: 'idle' };

/**
 * Turns the running pump into the session saved when the timer stops.
 */
export function toPumpingSession(
	pump: RunningPump,
	endTime: string,
): PumpingSession {
	return {
		endTime,
		id: pump.sessionId,
		side: pump.side,
		startTime: pump.startTime,
	};
}

/**
 * The household's pump timer for one side. Events that don't apply to the current state
 * are ignored, e.g. a second device pressing start while the pump runs.
 */
export function transitionPumpTimer(
	state: PumpTimerState,
	event: PumpTimerEvent,
): PumpTimerTransition {
	if (state.status === 'idle') {
		switch (event.type) {
			case 'start': {
				return { save: null, state: { pump: event.pump, status: 'running' } };
			}
			case 'resume': {
				const { id, side, startTime } = event.session;
				return {
					save: null,
					state: {
						pump: { sessionId: id, side, startTime },
						status: 'running',
					},
				};
			}
			case 'finish':
			case 'stop': {
				return { save: null, state };
			}
		}
	}

	switch (event.type) {
		case 'stop': {
			return {
				save: toPumpingSession(state.pump, event.endTime),
				state: PUMP_IDLE,
			};
		}
		case 'finish': {
			return { save: event.session, state: PUMP_IDLE };
		}
		case 'resume':
		case 'start': {
			return { save: null, state };
		}
	}
}
