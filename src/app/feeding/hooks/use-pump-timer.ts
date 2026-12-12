import type { Row, Store } from 'tinybase';
import type { PumpingSession, PumpingSide } from '@/types/pumping';
import type { PumpTimerState } from '../state/pump-timer';
import { useUpsertPumpingSession } from '@/hooks/use-pumping-sessions';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { getPumpTimerRowId, runningPumpSchema } from '@/types/active-session';
import { pumpingSessionSchema } from '@/types/pumping';
import { PUMP_IDLE, transitionPumpTimer } from '../state/pump-timer';
import { useSessionTimer } from './use-session-timer';

function toPumpTimerState(row: Row): PumpTimerState {
	if (Object.keys(row).length === 0) return PUMP_IDLE;

	const result = runningPumpSchema.safeParse(row);
	if (!result.success) {
		// eslint-disable-next-line no-console
		console.warn('Invalid running pump:', result.error.issues);
		return PUMP_IDLE;
	}

	return { pump: result.data, status: 'running' };
}

/**
 * A resumed session is saved again under its id; it keeps what was added
 * after it was first saved, like notes or the amount.
 */
function withSavedDetails(
	store: Store,
	session: PumpingSession,
): PumpingSession {
	const row = store.getRow(TABLE_IDS.PUMPING_SESSIONS, session.id);
	if (Object.keys(row).length === 0) return session;

	const saved = pumpingSessionSchema.safeParse({ ...row, id: session.id });
	return saved.success ? { ...saved.data, ...session } : session;
}

/**
 * The household's pump timer for one side, persisted in the active sessions
 * table so it survives reloads and is shared with other devices.
 */
export function usePumpTimer(side: PumpingSide) {
	return useSessionTimer({
		parse: toPumpTimerState,
		rowId: getPumpTimerRowId(side),
		toRow: (state) => (state.status === 'running' ? state.pump : undefined),
		transition: transitionPumpTimer,
		upsert: useUpsertPumpingSession(),
		withSavedDetails,
	});
}
