import type { DateRange } from '@/utils/get-range-dates';
import { useMemo } from 'react';
import { filterByRange } from '../utils/filter-by-range';

export interface StatisticsRange {
	primary: DateRange;
	secondary?: DateRange;
}

interface UseStatisticsRangeDataOptions<T> extends StatisticsRange {
	getTimestamp: (item: T) => string;
	items: readonly T[];
}

/** The items of the selected range and of the range it is compared to. */
export function useStatisticsRangeData<T>({
	getTimestamp,
	items,
	primary,
	secondary,
}: UseStatisticsRangeDataOptions<T>): { comparison?: T[]; current: T[] } {
	const current = useMemo(
		() => filterByRange(items, primary, getTimestamp),
		[getTimestamp, items, primary],
	);
	const comparison = useMemo(
		() =>
			secondary ? filterByRange(items, secondary, getTimestamp) : undefined,
		[getTimestamp, items, secondary],
	);

	return { comparison, current };
}
