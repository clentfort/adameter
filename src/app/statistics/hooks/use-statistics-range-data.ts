import type { DiaperChange } from '@/types/diaper';
import type { FeedingSession } from '@/types/feeding';
import type { StatisticsExclusion } from '@/types/statistics-exclusion';
import type { DateRange } from '@/utils/get-range-dates';
import type { ExcludedDays } from '../utils/excluded-days';
import { differenceInCalendarDays } from 'date-fns';
import { useMemo } from 'react';
import { createExcludedDays } from '../utils/excluded-days';
import { filterByRange } from '../utils/filter-by-range';

interface UseStatisticsRangeDataOptions {
	diaperChanges: DiaperChange[];
	exclusions?: readonly StatisticsExclusion[];
	primary: DateRange;
	secondary?: DateRange;
	sessions: FeedingSession[];
}

const NO_EXCLUSIONS: readonly StatisticsExclusion[] = [];

function countIncludedDays(range: DateRange, excludedDays: ExcludedDays) {
	return (
		differenceInCalendarDays(range.to, range.from) +
		1 -
		excludedDays.countBetween(range.from, range.to)
	);
}

function comparisonRange(
	range: DateRange | undefined,
	excludedDays: ExcludedDays,
) {
	return range && countIncludedDays(range, excludedDays) > 0
		? range
		: undefined;
}

function canCompareTotals(
	primary: DateRange,
	secondary: DateRange | undefined,
	excludedDays: ExcludedDays,
) {
	return (
		secondary !== undefined &&
		countIncludedDays(primary, excludedDays) ===
			countIncludedDays(secondary, excludedDays)
	);
}

export function useStatisticsRangeData({
	diaperChanges,
	exclusions = NO_EXCLUSIONS,
	primary,
	secondary,
	sessions,
}: UseStatisticsRangeDataOptions) {
	const diaperExcludedDays = useMemo(
		() =>
			createExcludedDays(
				exclusions.filter(({ category }) => category !== 'feeding'),
			),
		[exclusions],
	);
	const feedingExcludedDays = useMemo(
		() =>
			createExcludedDays(
				exclusions.filter(({ category }) => category !== 'diaper'),
			),
		[exclusions],
	);
	const includedSessions = useMemo(
		() =>
			sessions.filter(
				({ startTime }) => !feedingExcludedDays.excludes(startTime),
			),
		[sessions, feedingExcludedDays],
	);
	const includedDiaperChanges = useMemo(
		() =>
			diaperChanges.filter(
				({ timestamp }) => !diaperExcludedDays.excludes(timestamp),
			),
		[diaperChanges, diaperExcludedDays],
	);

	const filteredSessions = useMemo(
		() =>
			filterByRange(includedSessions, primary, (session) => session.startTime),
		[includedSessions, primary],
	);
	const comparisonSessions = useMemo(() => {
		const range = comparisonRange(secondary, feedingExcludedDays);
		return range
			? filterByRange(includedSessions, range, (session) => session.startTime)
			: undefined;
	}, [includedSessions, secondary, feedingExcludedDays]);

	const filteredDiaperChanges = useMemo(
		() =>
			filterByRange(
				includedDiaperChanges,
				primary,
				(change) => change.timestamp,
			),
		[includedDiaperChanges, primary],
	);
	const comparisonDiaperChanges = useMemo(() => {
		const range = comparisonRange(secondary, diaperExcludedDays);
		return range
			? filterByRange(
					includedDiaperChanges,
					range,
					(change) => change.timestamp,
				)
			: undefined;
	}, [includedDiaperChanges, secondary, diaperExcludedDays]);

	return {
		canCompareDiaperTotals: canCompareTotals(
			primary,
			secondary,
			diaperExcludedDays,
		),
		canCompareFeedingTotals: canCompareTotals(
			primary,
			secondary,
			feedingExcludedDays,
		),
		comparisonDiaperChanges,
		comparisonSessions,
		diaperExcludedDays,
		feedingExcludedDays,
		filteredDiaperChanges,
		filteredSessions,
		includedDiaperChanges,
		includedSessions,
	};
}
