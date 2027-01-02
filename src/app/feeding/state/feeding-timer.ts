import type { RunningFeeding } from '@/types/active-session';
import type { FeedingSession } from '@/types/feeding';

export type FeedingTimerState =
	{ status: 'idle' } | { feeding: RunningFeeding; status: 'running' };

export type FeedingTimerEvent =
	| { feeding: RunningFeeding; type: 'start' }
	| { session: FeedingSession; type: 'resume' }
	| { endTime: string; sessionId: string; type: 'stop' }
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
	const timing = {
		endTime,
		id: feeding.sessionId,
		startTime: feeding.startTime,
	};

	return feeding.type === 'breast'
		? { ...timing, breast: feeding.breast, type: 'breast' }
		: { ...timing, contents: feeding.contents, type: 'bottle' };
}

function toRunningFeeding(session: FeedingSession): RunningFeeding {
	const timer = { sessionId: session.id, startTime: session.startTime };

	return session.type === 'breast'
		? { ...timer, breast: session.breast, type: 'breast' }
		: { ...timer, contents: session.contents, type: 'bottle' };
}

export function transitionFeedingTimer(
	state: FeedingTimerState,
	event: FeedingTimerEvent,
): FeedingTimerTransition {
	if (state.status === 'idle') {
		if (event.type !== 'start' && event.type !== 'resume')
			return { save: null, state };
		const feeding =
			event.type === 'start' ? event.feeding : toRunningFeeding(event.session);
		return { save: null, state: { feeding, status: 'running' } };
	}
	if (event.type === 'finish') {
		// Another device may have started a new timer while the form was open.
		return {
			save: event.session,
			state: event.session.id === state.feeding.sessionId ? IDLE : state,
		};
	}
	if (event.type === 'stop' && event.sessionId === state.feeding.sessionId) {
		return {
			save: toFeedingSession(state.feeding, event.endTime),
			state: IDLE,
		};
	}
	return { save: null, state };
}
