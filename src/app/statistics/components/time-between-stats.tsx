import type { FeedingSession } from '@/types/feeding';
import type { ExcludedDays } from '../utils/excluded-days';
import { differenceInSeconds } from 'date-fns';
import { useMemo } from 'react';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import ComparisonValue from './comparison-value';
import StatsCard, { StatHeadline } from './stats-card';

interface TimeBetweenStatsProps {
	comparisonSessions?: FeedingSession[];
	excludedDays?: ExcludedDays;
	sessions: FeedingSession[];
}

function calculateAvgTimeBetween(
	sessions: FeedingSession[],
	excludedDays?: ExcludedDays,
) {
	if (sessions.length <= 1) return null;

	// Sort sessions by start time (newest first)
	const sortedSessions = [...sessions].sort(
		(a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime(),
	);

	// Calculate average time between feedings
	let totalTimeBetween = 0;
	let timeBetweenCount = 0;
	let hasObservedGap = false;

	for (let i = 1; i < sortedSessions.length; i++) {
		if (
			excludedDays?.overlaps(
				sortedSessions[i].startTime,
				sortedSessions[i - 1].startTime,
			)
		)
			continue;
		hasObservedGap = true;
		const timeBetween = Math.abs(
			differenceInSeconds(
				new Date(sortedSessions[i].startTime),
				new Date(sortedSessions[i - 1].startTime),
			),
		);

		if (timeBetween > 0) {
			totalTimeBetween += timeBetween;
			timeBetweenCount++;
		}
	}

	if (!hasObservedGap) return null;
	return timeBetweenCount > 0 ? totalTimeBetween / timeBetweenCount : 0;
}

export default function TimeBetweenStats({
	comparisonSessions,
	excludedDays,
	sessions = [],
}: TimeBetweenStatsProps) {
	const avgTime = useMemo(
		() => calculateAvgTimeBetween(sessions, excludedDays),
		[sessions, excludedDays],
	);
	const prevAvgTime = useMemo(
		() =>
			comparisonSessions
				? calculateAvgTimeBetween(comparisonSessions, excludedDays)
				: null,
		[comparisonSessions, excludedDays],
	);
	if (avgTime === null) return null;

	return (
		<StatsCard
			title={
				<fbt desc="Title for the average time between feedings statistics card">
					Time Between Feedings
				</fbt>
			}
		>
			<StatHeadline
				comparison={
					prevAvgTime ? (
						<ComparisonValue
							current={avgTime}
							inverse={true}
							previous={prevAvgTime}
						/>
					) : null
				}
				value={formatDurationAbbreviated(avgTime)}
			/>
		</StatsCard>
	);
}
