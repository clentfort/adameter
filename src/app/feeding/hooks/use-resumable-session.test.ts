import type { FeedingSession } from '@/types/feeding';
import { act, renderHook } from '@testing-library/react';
import { subMinutes } from 'date-fns';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLatestFeedingSessionRecord } from '@/hooks/use-feeding-sessions';
import { useResumableSession } from './use-resumable-session';

vi.mock('@/hooks/use-feeding-sessions');

const mockUseLatestFeedingSession = vi.mocked(useLatestFeedingSessionRecord);

describe('useResumableSession', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should return undefined when there is no latest feeding session', () => {
		mockUseLatestFeedingSession.mockReturnValue(undefined);
		const { result } = renderHook(() => useResumableSession());
		expect(result.current).toBeUndefined();
	});

	it('should return a resumable session if the latest session ended less than 5 minutes ago', () => {
		const session: FeedingSession = {
			breast: 'left',
			endTime: subMinutes(new Date(), 4).toISOString(),
			id: '1',
			startTime: new Date().toISOString(),
			type: 'breast',
		};
		mockUseLatestFeedingSession.mockReturnValue(session);
		const { result } = renderHook(() => useResumableSession());
		expect(result.current).toEqual(session);
	});

	it('should return a bottle without a duration that was given less than 5 minutes ago', () => {
		const givenAt = subMinutes(new Date(), 3).toISOString();
		const bottle: FeedingSession = {
			contents: 'formula',
			endTime: givenAt,
			id: '1',
			startTime: givenAt,
			type: 'bottle',
		};
		mockUseLatestFeedingSession.mockReturnValue(bottle);
		const { result } = renderHook(() => useResumableSession());
		expect(result.current).toEqual(bottle);
	});

	it('should return undefined if the latest session ended more than 5 minutes ago', () => {
		const session: FeedingSession = {
			breast: 'left',
			endTime: subMinutes(new Date(), 6).toISOString(),
			id: '1',
			startTime: new Date().toISOString(),
			type: 'breast',
		};
		mockUseLatestFeedingSession.mockReturnValue(session);
		const { result } = renderHook(() => useResumableSession());
		expect(result.current).toBeUndefined();
	});

	it('should invalidate the session after 5 minutes', () => {
		const session: FeedingSession = {
			breast: 'left',
			endTime: subMinutes(new Date(), 4).toISOString(),
			id: '1',
			startTime: new Date().toISOString(),
			type: 'breast',
		};
		mockUseLatestFeedingSession.mockReturnValue(session);
		const { result } = renderHook(() => useResumableSession());
		expect(result.current).toEqual(session);

		act(() => {
			vi.advanceTimersByTime(60 * 1000);
		});

		expect(result.current).toBeUndefined();
	});

	it('should clear the timeout when the page becomes hidden and reset it when it becomes visible again', () => {
		const session: FeedingSession = {
			breast: 'left',
			endTime: subMinutes(new Date(), 4).toISOString(),
			id: '1',
			startTime: new Date().toISOString(),
			type: 'breast',
		};
		mockUseLatestFeedingSession.mockReturnValue(session);
		const { result } = renderHook(() => useResumableSession());
		expect(result.current).toEqual(session);

		Object.defineProperty(document, 'visibilityState', {
			value: 'hidden',
			writable: true,
		});
		act(() => {
			document.dispatchEvent(new Event('visibilitychange'));
		});

		act(() => {
			vi.advanceTimersByTime(60 * 1000);
		});

		expect(result.current).toEqual(session);

		Object.defineProperty(document, 'visibilityState', {
			value: 'visible',
			writable: true,
		});
		act(() => {
			document.dispatchEvent(new Event('visibilitychange'));
		});

		act(() => {
			vi.advanceTimersByTime(60 * 1000);
		});

		expect(result.current).toBeUndefined();
	});
});
