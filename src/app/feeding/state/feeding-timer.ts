import type { RunningFeeding } from '@/types/active-session';
import type { FeedingSession } from '@/types/feeding';

export type FeedingTimerState =
	{ status: 'idle' } | { feeding: RunningFeeding; status: 'running' };

export type FeedingTimerEvent =
	| {
			breast: 'left' | 'right';
			sessionId: string;
			startTime: string;
			type: 'start';
	  }
	| { session: FeedingSession; type: 'resume' }
	| { endTime: string; type: 'stop' }
	| { session: FeedingSession; type: 'finish' };

export interface FeedingTimerTransition {
	save: FeedingSession | null; // The session to persist with the transition.
	state: FeedingTimerState;
}

export const IDLE: FeedingTimerState = { status: 'idle' };

/**
 * Turns the running feeding into the session saved when the timer stops.
 */
export function toFeedingSession(
	feeding: RunningFeeding,
	endTime: string,
): FeedingSession {
	return {
		breast: feeding.breast,
		endTime,
		id: feeding.sessionId,
		startTime: feeding.startTime,
		type: feeding.type,
	};
}

function unchanged(state: FeedingTimerState): FeedingTimerTransition {
	return { save: null, state };
}

function transitionIdle(
	state: FeedingTimerState,
	event: FeedingTimerEvent,
): FeedingTimerTransition {
	switch (event.type) {
		case 'start': {
			return {
				save: null,
				state: {
					feeding: {
						breast: event.breast,
						sessionId: event.sessionId,
						startTime: event.startTime,
						type: 'breast',
					},
					status: 'running',
				},
			};
		}
		case 'resume': {
			// Only breastfeeds can be resumed until bottles get a timer.
			if (event.session.type !== 'breast') return unchanged(state);
			return {
				save: null,
				state: {
					feeding: {
						breast: event.session.breast,
						sessionId: event.session.id,
						startTime: event.session.startTime,
						type: 'breast',
					},
					status: 'running',
				},
			};
		}
		case 'finish':
		case 'stop': {
			return unchanged(state);
		}
	}
}

function transitionRunning(
	state: Extract<FeedingTimerState, { status: 'running' }>,
	event: FeedingTimerEvent,
): FeedingTimerTransition {
	switch (event.type) {
		case 'stop': {
			return {
				save: toFeedingSession(state.feeding, event.endTime),
				state: IDLE,
			};
		}
		case 'finish': {
			return { save: event.session, state: IDLE };
		}
		case 'resume':
		case 'start': {
			return unchanged(state);
		}
	}
}

/**
 * The feeding timer of one child. Events that don't apply to the current
 * state are ignored, e.g. a second device pressing start while a timer
 * already runs.
 */
export function transitionFeedingTimer(
	state: FeedingTimerState,
	event: FeedingTimerEvent,
): FeedingTimerTransition {
	return state.status === 'idle'
		? transitionIdle(state, event)
		: transitionRunning(state, event);
}
