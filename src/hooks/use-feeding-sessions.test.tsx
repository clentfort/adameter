import type { FeedingSession } from '@/types/feeding';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
	STORE_VALUE_SELECTED_PROFILE_ID,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import {
	useFeedingSession,
	useFeedingSessionsSnapshot,
	useLastBottleContents,
	useLatestFeedingSessionRecord,
	useRemoveFeedingSession,
	useUpsertFeedingSession,
} from './use-feeding-sessions';

vi.mock('@/utils/device-id', () => ({
	getDeviceId: () => 'test-device-id',
}));

describe('useFeedingSessions', () => {
	describe('useUpsertFeedingSession', () => {
		it('should create a new feeding session', () => {
			const store = createTestStore();
			const { result } = renderHook(() => useUpsertFeedingSession(), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			const newSession = {
				breast: 'left',
				endTime: '2024-01-01T10:10:00Z',
				id: 'f1',
				startTime: '2024-01-01T10:00:00Z',
				type: 'breast',
			} as FeedingSession;

			act(() => {
				result.current(newSession);
			});

			expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'f1')).toEqual({
				breast: 'left',
				deviceId: 'test-device-id',
				endTime: '2024-01-01T10:10:00Z',
				startTime: '2024-01-01T10:00:00Z',
				type: 'breast',
			});
		});
	});

	describe('useRemoveFeedingSession', () => {
		it('should remove a feeding session by id', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f1', {
				breast: 'left',
				endTime: '2024-01-01T10:10:00Z',
				startTime: '2024-01-01T10:00:00Z',
				type: 'breast',
			});

			const { result } = renderHook(() => useRemoveFeedingSession(), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			act(() => {
				result.current('f1');
			});

			expect(store.hasRow(TABLE_IDS.FEEDING_SESSIONS, 'f1')).toBe(false);
		});
	});

	describe('useFeedingSession', () => {
		it('should return undefined for undefined id', () => {
			const { result } = renderHook(() => useFeedingSession(undefined), {
				wrapper: TinyBaseTestWrapper,
			});
			expect(result.current).toBeUndefined();
		});

		it('should return the feeding session for valid id', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f1', {
				breast: 'left',
				endTime: '2024-01-01T10:10:00Z',
				startTime: '2024-01-01T10:00:00Z',
				type: 'breast',
			});

			const { result } = renderHook(() => useFeedingSession('f1'), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			expect(result.current).toEqual({
				breast: 'left',
				endTime: '2024-01-01T10:10:00Z',
				id: 'f1',
				startTime: '2024-01-01T10:00:00Z',
				type: 'breast',
			});
		});
	});

	describe('useFeedingSessionsSnapshot', () => {
		it('should return all feeding sessions', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f1', {
				breast: 'left',
				endTime: '2024-01-01T10:10:00Z',
				startTime: '2024-01-01T10:00:00Z',
				type: 'breast',
			});

			const { result } = renderHook(() => useFeedingSessionsSnapshot(), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			expect(result.current).toHaveLength(1);
			expect(result.current[0].id).toBe('f1');
		});
	});

	it('falls back to the previous bottle when the latest is deleted', () => {
		const store = createTestStore();
		const table = TABLE_IDS.FEEDING_SESSIONS;
		const bottle = {
			contents: 'formula',
			startTime: '2026-01-01T10:00:00Z',
			type: 'bottle',
		};
		store.setRow(table, 'first', {
			...bottle,
			endTime: '2026-01-01T10:10:00Z',
		});
		store.setRow(table, 'second', {
			...bottle,
			contents: 'mixed',
			endTime: '2026-01-01T10:20:00Z',
		});
		store.setRow(table, 'breast', {
			breast: 'left',
			endTime: '2026-01-01T10:30:00Z',
			startTime: '2026-01-01T10:25:00Z',
			type: 'breast',
		});
		const { result } = renderHook(useLastBottleContents, {
			wrapper: ({ children }) => (
				<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
			),
		});
		expect(result.current).toBe('mixed');
		act(() => {
			store.delRow(table, 'second');
		});
		expect(result.current).toBe('formula');
		act(() => {
			store.delRow(table, 'first');
		});
		expect(result.current).toBe('unspecified');
	});

	describe('useLatestFeedingSessionRecord', () => {
		it('should return the latest feeding session by endTime', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f1', {
				breast: 'left',
				endTime: '2024-01-01T10:30:00Z',
				startTime: '2024-01-01T10:20:00Z',
				type: 'breast',
			});
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f2', {
				breast: 'right',
				endTime: '2024-01-01T11:30:00Z',
				startTime: '2024-01-01T11:20:00Z',
				type: 'breast',
			});

			const { result } = renderHook(() => useLatestFeedingSessionRecord(), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			expect(result.current?.id).toBe('f2');
		});

		it('should improve coverage by handling multi-profile filtering and invalid records', () => {
			const store = createTestStore();
			// Valid record for the current profile
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f1', {
				breast: 'left',
				endTime: '2024-01-01T10:30:00Z',
				profileId: 'p1',
				startTime: '2024-01-01T10:20:00Z',
				type: 'breast',
			});
			// Another valid record but earlier (to test the comparison branch)
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f0', {
				breast: 'right',
				endTime: '2024-01-01T09:30:00Z',
				profileId: 'p1',
				startTime: '2024-01-01T09:20:00Z',
				type: 'breast',
			});
			// Record for a different profile (should be filtered out)
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f2', {
				breast: 'right',
				endTime: '2024-01-01T11:30:00Z',
				profileId: 'other-profile',
				startTime: '2024-01-01T11:20:00Z',
				type: 'breast',
			});
			// Invalid record - missing startTime (should be skipped and warn)
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'invalid-record', {
				breast: 'left',
				endTime: '2024-01-01T12:30:00Z',
				profileId: 'p1',
				type: 'breast',
			});

			store.setValue(STORE_VALUE_SELECTED_PROFILE_ID, 'p1');

			const { result } = renderHook(() => useLatestFeedingSessionRecord(), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			expect(result.current?.id).toBe('f1');
		});
	});
});
