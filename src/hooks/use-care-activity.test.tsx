import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import {
	getFeedingTimerRowId,
	getPumpTimerRowId,
} from '@/types/active-session';
import { useCareActivity } from './use-care-activity';

const startTime = '2026-01-01T10:00:00Z';

afterEach(() => {
	cleanup();
	localStorage.clear();
	vi.restoreAllMocks();
});

it('reacts to synchronized timer and profile changes without borrowing an orphan timer', () => {
	const store = createTestStore();
	const { result } = renderHook(() => useCareActivity(), {
		wrapper: ({ children }) => (
			<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
		),
	});
	const breast = {
		breast: 'left',
		sessionId: 'nursing',
		startTime,
		type: 'breast',
	};
	expect(result.current).toEqual({ feedings: [], pumps: [] });

	act(() => {
		store.setRow(TABLE_IDS.PROFILES, 'mika', {
			name: 'Mika',
			trackFeeding: false,
		});
		store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('mika'), {
			...breast,
			profileId: 'mika',
		});
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('ada'), {
			...breast,
			sessionId: 'other',
		});
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('gone'), {
			...breast,
			profileId: 'gone',
		});
	});
	expect(result.current.feedings).toMatchObject([
		{
			profile: { id: 'ada', name: 'Ada' },
			session: { ...breast, sessionId: 'other' },
		},
		{
			profile: { id: 'mika', name: 'Mika', trackFeeding: false },
			session: breast,
		},
	]);

	act(() => store.delRow(TABLE_IDS.PROFILES, 'mika'));
	expect(result.current.feedings.map(({ profile }) => profile.id)).toEqual([
		'ada',
	]);
});

it('ignores malformed profiles, mismatched owners/slots and timers that cannot show elapsed time', () => {
	const store = createTestStore();
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	const breast = {
		breast: 'left',
		sessionId: 'feeding',
		startTime,
		type: 'breast',
	};
	store.setRow(TABLE_IDS.PROFILES, 'badProfile', { name: 7 });
	store.setRow(TABLE_IDS.PROFILES, 'badDate', { name: 'Mika' });
	store.setRow(TABLE_IDS.PROFILES, 'badKind', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'wrongOwner', { name: 'Bea' });
	store.setRow(
		TABLE_IDS.ACTIVE_SESSIONS,
		getFeedingTimerRowId('badProfile'),
		breast,
	);
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('badDate'), {
		...breast,
		startTime: 'not a date',
	});
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('badKind'), {
		...breast,
		type: 'unsupported',
	});
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('wrongOwner'), {
		...breast,
		profileId: 'badDate',
	});
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getPumpTimerRowId('left'), {
		sessionId: 'wrong',
		side: 'right',
		startTime,
	});
	const rightPump = { sessionId: 'right', side: 'right', startTime };
	store.setRow(
		TABLE_IDS.ACTIVE_SESSIONS,
		getPumpTimerRowId('right'),
		rightPump,
	);

	const { result } = renderHook(() => useCareActivity(), {
		wrapper: ({ children }) => (
			<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
		),
	});
	expect(result.current).toEqual({ feedings: [], pumps: [rightPump] });

	const leftPump = { sessionId: 'left', side: 'left', startTime };
	act(() =>
		store.setRow(
			TABLE_IDS.ACTIVE_SESSIONS,
			getPumpTimerRowId('left'),
			leftPump,
		),
	);
	expect(result.current.pumps).toEqual([leftPump, rightPump]);
});
