import type { Row, Store } from 'tinybase';
import { useMemo } from 'react';
import { useRow, useStore } from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';

interface TimerOptions<State, Event, Session> {
	parse: (row: Row) => State;
	rowId: string;
	toRow: (state: State) => Row | undefined;
	transition: (
		state: State,
		event: Event,
	) => { save: Session | null; state: State };
	upsert: (session: Session) => void;
	withSavedDetails: (store: Store, session: Session) => Session;
}

export function useSessionTimer<State, Event, Session>({
	parse,
	rowId,
	toRow,
	transition,
	upsert,
	withSavedDetails,
}: TimerOptions<State, Event, Session>) {
	const store = useStore()!;
	const row = useRow(TABLE_IDS.ACTIVE_SESSIONS, rowId, store);
	const state = useMemo(() => parse(row), [parse, row]);

	function dispatch(event: Event) {
		// Another device may have updated the timer since the last render.
		const current = parse(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, rowId));
		const { save, state: next } = transition(current, event);
		if (next === current && !save) return false;

		store.transaction(() => {
			const active = toRow(next);
			if (active) store.setRow(TABLE_IDS.ACTIVE_SESSIONS, rowId, active);
			else store.delRow(TABLE_IDS.ACTIVE_SESSIONS, rowId);
			if (save) upsert(withSavedDetails(store, save));
		});
		return true;
	}

	return [state, dispatch] as const;
}
