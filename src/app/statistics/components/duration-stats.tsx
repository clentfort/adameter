import type { BreastFeedingSession } from '@/types/feeding';
import { useMemo } from 'react';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import ComparisonValue from './comparison-value';
import StatsCard, { StatBreakdownRow, StatHeadline } from './stats-card';

interface DurationStatsProps {
	comparisonSessions?: BreastFeedingSession[];
	sessions: BreastFeedingSession[];
}

function calculateAvgDuration(sessions: BreastFeedingSession[]) {
	if (sessions.length === 0) return { left: 0, right: 0, total: 0 };

	let totalDuration = 0;
	let leftDuration = 0;
	let rightDuration = 0;
	let leftCount = 0;
	let rightCount = 0;

	sessions.forEach((session) => {
		totalDuration += getFeedingDurationInSeconds(session);
		if (session.breast === 'left') {
			leftDuration += getFeedingDurationInSeconds(session);
			leftCount++;
		} else {
			rightDuration += getFeedingDurationInSeconds(session);
			rightCount++;
		}
	});

	return {
		left: leftCount > 0 ? Math.round(leftDuration / leftCount) : 0,
		right: rightCount > 0 ? Math.round(rightDuration / rightCount) : 0,
		total: Math.round(totalDuration / sessions.length),
	};
}

export default function DurationStats({
	comparisonSessions,
	sessions = [],
}: DurationStatsProps) {
	const avgDuration = useMemo(() => calculateAvgDuration(sessions), [sessions]);
	const prevAvgDuration = useMemo(
		() =>
			comparisonSessions ? calculateAvgDuration(comparisonSessions) : null,
		[comparisonSessions],
	);
	if (sessions.length === 0) return null;

	return (
		<StatsCard
			title={
				<fbt desc="Title for the average feeding duration statistics card">
					Average Feeding Duration
				</fbt>
			}
		>
			<StatHeadline
				comparison={
					prevAvgDuration && (
						<ComparisonValue
							current={avgDuration.total}
							previous={prevAvgDuration.total}
						/>
					)
				}
				value={formatDurationAbbreviated(avgDuration.total)}
			/>
			<StatBreakdownRow
				className="mt-1"
				label={
					<fbt desc="Label for the average feeding duration on the left breast">
						Left Breast
					</fbt>
				}
				value={
					<>
						<span className="text-left-breast-dark">
							{formatDurationAbbreviated(avgDuration.left)}
						</span>
						{prevAvgDuration && (
							<ComparisonValue
								current={avgDuration.left}
								previous={prevAvgDuration.left}
							/>
						)}
					</>
				}
			/>
			<StatBreakdownRow
				label={
					<fbt desc="Label for the average feeding duration on the right breast">
						Right Breast
					</fbt>
				}
				value={
					<>
						<span className="text-right-breast-dark">
							{formatDurationAbbreviated(avgDuration.right)}
						</span>
						{prevAvgDuration && (
							<ComparisonValue
								current={avgDuration.right}
								previous={prevAvgDuration.right}
							/>
						)}
					</>
				}
			/>
		</StatsCard>
	);
}
