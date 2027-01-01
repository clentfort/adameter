'use client';

import type { DiaperChange } from '@/types/diaper';
import type { ExcludedDays } from '../utils/excluded-days';
import { differenceInSeconds } from 'date-fns';
import { useMemo } from 'react';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import ComparisonValue from './comparison-value';
import StatsCard, { StatHeadline } from './stats-card';

interface TimeBetweenDiaperChangesStatsProps {
	comparisonDiaperChanges?: DiaperChange[];
	diaperChanges: DiaperChange[];
	excludedDays?: ExcludedDays;
}

function calculateAvgTimeBetween(
	changes: DiaperChange[],
	excludedDays?: ExcludedDays,
) {
	if (changes.length < 2) return 0;
	const sorted = [...changes].sort((a, b) =>
		a.timestamp.localeCompare(b.timestamp),
	);
	let totalSeconds = 0;
	let gaps = 0;
	for (let i = 1; i < sorted.length; i++) {
		if (excludedDays?.overlaps(sorted[i - 1].timestamp, sorted[i].timestamp))
			continue;
		gaps++;
		totalSeconds += differenceInSeconds(
			new Date(sorted[i].timestamp),
			new Date(sorted[i - 1].timestamp),
		);
	}
	return gaps ? totalSeconds / gaps : null;
}

export default function TimeBetweenDiaperChangesStats({
	comparisonDiaperChanges,
	diaperChanges = [],
	excludedDays,
}: TimeBetweenDiaperChangesStatsProps) {
	const avgSeconds = useMemo(
		() => calculateAvgTimeBetween(diaperChanges, excludedDays),
		[diaperChanges, excludedDays],
	);
	const prevAvgSeconds = useMemo(
		() =>
			comparisonDiaperChanges
				? calculateAvgTimeBetween(comparisonDiaperChanges, excludedDays)
				: null,
		[comparisonDiaperChanges, excludedDays],
	);

	if (avgSeconds === null) return null;

	return (
		<StatsCard
			title={
				<fbt desc="Title for average time between diaper changes stat">
					Avg Time Between
				</fbt>
			}
		>
			<StatHeadline
				comparison={
					prevAvgSeconds !== null && (
						<ComparisonValue
							current={avgSeconds}
							inverse
							previous={prevAvgSeconds}
						/>
					)
				}
				value={formatDurationAbbreviated(avgSeconds)}
			/>
		</StatsCard>
	);
}
