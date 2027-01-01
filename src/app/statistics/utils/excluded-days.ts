import type { StatisticsExclusion } from '@/types/statistics-exclusion';
import { differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';

type Timestamp = Date | string;
type DayRange = Pick<StatisticsExclusion, 'from' | 'to'>;

function localDayKey(timestamp: Timestamp): string | undefined {
	const date = new Date(timestamp);
	return isValid(date) ? dateToDateInputValue(date) : undefined;
}

export function createExcludedDays(ranges: readonly DayRange[]) {
	const merged: DayRange[] = [];
	for (const range of [...ranges].sort((a, b) =>
		a.from.localeCompare(b.from),
	)) {
		const last = merged.at(-1);
		if (last && last.to >= range.from) {
			if (range.to > last.to) last.to = range.to;
		} else {
			merged.push({ from: range.from, to: range.to });
		}
	}

	function contains(day: string) {
		return merged.some(({ from, to }) => day >= from && day <= to);
	}

	return {
		contains,
		countBetween(start: Date, end: Date) {
			if (!merged.length || end < start) return 0;
			const startKey = localDayKey(start);
			const endKey = localDayKey(end);
			if (!startKey || !endKey) return 0;
			return merged.reduce((count, { from, to }) => {
				if (from > endKey || to < startKey) return count;
				const first = parseISO(from > startKey ? from : startKey);
				const last = parseISO(to < endKey ? to : endKey);
				return count + differenceInCalendarDays(last, first) + 1;
			}, 0);
		},
		excludes(timestamp: Timestamp) {
			const day = merged.length ? localDayKey(timestamp) : undefined;
			return day !== undefined && contains(day);
		},
		overlaps(start: Timestamp, end: Timestamp) {
			if (!merged.length) return false;
			const first = localDayKey(start);
			const last = localDayKey(end);
			if (!first || !last) return false;
			return merged.some(({ from, to }) => from <= last && to >= first);
		},
	};
}

export type ExcludedDays = ReturnType<typeof createExcludedDays>;
