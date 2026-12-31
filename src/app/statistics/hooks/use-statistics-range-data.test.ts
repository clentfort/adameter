import type { FeedingSession } from '@/types/feeding';
import type { DateRange } from '@/utils/get-range-dates';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStatisticsRangeData } from './use-statistics-range-data';

describe('useStatisticsRangeData', () => {
	const primaryRange: DateRange = {
		from: new Date('2025-01-01T00:00:00.000Z'),
		to: new Date('2025-01-07T23:59:59.999Z'),
	};

	const secondaryRange: DateRange = {
		from: new Date('2024-12-25T00:00:00.000Z'),
		to: new Date('2024-12-31T23:59:59.999Z'),
	};

	const sessions: FeedingSession[] = [
		{
			breast: 'left',
			endTime: '2024-12-28T10:10:00.000Z',
			id: 's1',
			startTime: '2024-12-28T10:00:00.000Z', // secondary
			type: 'breast',
		},
		{
			breast: 'right',
			endTime: '2025-01-02T10:10:00.000Z',
			id: 's2',
			startTime: '2025-01-02T10:00:00.000Z', // primary
			type: 'breast',
		},
	];

	const getTimestamp = (session: FeedingSession) => session.startTime;

	it('splits items into the selected and the compared range', () => {
		const { result } = renderHook(() =>
			useStatisticsRangeData({
				getTimestamp,
				items: sessions,
				primary: primaryRange,
				secondary: secondaryRange,
			}),
		);

		expect(result.current).toEqual({
			comparison: [sessions[0]],
			current: [sessions[1]],
		});
	});

	it('has no comparison without a secondary range', () => {
		const { result } = renderHook(() =>
			useStatisticsRangeData({
				getTimestamp,
				items: sessions,
				primary: primaryRange,
			}),
		);

		expect(result.current).toEqual({
			comparison: undefined,
			current: [sessions[1]],
		});
	});
});
