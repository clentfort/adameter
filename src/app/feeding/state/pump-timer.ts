import type { RunningPump } from '@/types/active-session';
import type { PumpingSession } from '@/types/pumping';

export type PumpTimerState =
	{ pump: RunningPump; status: 'running' } | { status: 'idle' };

export type PumpTimerEvent =
	| { endTime: string; sessionId: string; type: 'stop' }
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

function toRunningPump({ id, side, startTime }: PumpingSession): RunningPump {
	return { sessionId: id, side, startTime };
}

export function transitionPumpTimer(
	state: PumpTimerState,
	event: PumpTimerEvent,
): PumpTimerTransition {
	if (state.status === 'idle') {
		if (event.type !== 'start' && event.type !== 'resume')
			return { save: null, state };
		const pump =
			event.type === 'start' ? event.pump : toRunningPump(event.session);
		return { save: null, state: { pump, status: 'running' } };
	}
	if (event.type === 'finish') {
		// A manual entry may still be open when another device starts a new timer.
		return {
			save: event.session,
			state: event.session.id === state.pump.sessionId ? PUMP_IDLE : state,
		};
	}
	if (event.type === 'stop' && event.sessionId === state.pump.sessionId) {
		return {
			save: toPumpingSession(state.pump, event.endTime),
			state: PUMP_IDLE,
		};
	}
	return { save: null, state };
}
