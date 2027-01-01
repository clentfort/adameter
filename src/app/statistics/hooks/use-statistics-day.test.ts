import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStatisticsDay } from './use-statistics-day';

describe('useStatisticsDay', () => {
	afterEach(() => vi.useRealTimers());

	it('advances to the next local day at midnight without leaving statistics', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2024, 0, 15, 23, 59, 59));
		const { result } = renderHook(() => useStatisticsDay());

		expect(result.current).toBe(new Date(2024, 0, 15).getTime());
		act(() => vi.advanceTimersByTime(1000));
		expect(result.current).toBe(new Date(2024, 0, 16).getTime());
	});
});
