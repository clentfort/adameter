import type { BreastFeedingSession } from '@/types/feeding';
import { useMemo } from 'react';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import ComparisonValue from './comparison-value';
import StatsCard, { StatHeadline } from './stats-card';

interface TotalDurationStatsProps {
	comparisonSessions?: BreastFeedingSession[];
	sessions: BreastFeedingSession[];
}

export default function TotalDurationStats({
	comparisonSessions,
	sessions = [],
}: TotalDurationStatsProps) {
	// Calculate total duration
	const totalDurationInSeconds = useMemo(
		() =>
			sessions.reduce(
				(sum, session) => sum + getFeedingDurationInSeconds(session),
				0,
			),
		[sessions],
	);

	const prevTotalDurationInSeconds = useMemo(
		() =>
			comparisonSessions?.reduce(
				(sum, session) => sum + getFeedingDurationInSeconds(session),
				0,
			),
		[comparisonSessions],
	);

	if (sessions.length === 0) return null;

	return (
		<StatsCard
			title={
				<fbt desc="Title for the total feeding duration statistics card">
					Total feeding duration
				</fbt>
			}
		>
			<StatHeadline
				comparison={
					prevTotalDurationInSeconds !== undefined && (
						<ComparisonValue
							current={totalDurationInSeconds}
							previous={prevTotalDurationInSeconds}
						/>
					)
				}
				value={formatDurationAbbreviated(totalDurationInSeconds)}
			/>
		</StatsCard>
	);
}
