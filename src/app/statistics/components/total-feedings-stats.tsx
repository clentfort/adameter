import type { FeedingSession } from '@/types/feeding';
import { useMemo } from 'react';
import ComparisonValue from './comparison-value';
import StatsCard, { StatBreakdownRow, StatHeadline } from './stats-card';

interface TotalFeedingsStatsProps {
	comparisonSessions?: FeedingSession[];
	sessions: FeedingSession[];
}

function countFeedings(
	sessions: FeedingSession[],
	kind: 'bottle' | 'left' | 'right',
) {
	return sessions.filter((session) =>
		session.type === 'bottle' ? kind === 'bottle' : session.breast === kind,
	).length;
}

function calculateFeedingCounts(
	sessions: FeedingSession[],
	comparisonSessions?: FeedingSession[],
) {
	const leftCount = countFeedings(sessions, 'left');
	const rightCount = countFeedings(sessions, 'right');
	const bottleCount = countFeedings(sessions, 'bottle');
	const prevLeftCount = comparisonSessions
		? countFeedings(comparisonSessions, 'left')
		: undefined;
	const prevRightCount = comparisonSessions
		? countFeedings(comparisonSessions, 'right')
		: undefined;
	const prevBottleCount = comparisonSessions
		? countFeedings(comparisonSessions, 'bottle')
		: undefined;
	return {
		bottleCount,
		leftCount,
		prevBottleCount,
		prevLeftCount,
		prevRightCount,
		rightCount,
	};
}

export default function TotalFeedingsStats({
	comparisonSessions,
	sessions = [],
}: TotalFeedingsStatsProps) {
	const {
		bottleCount,
		leftCount,
		prevBottleCount,
		prevLeftCount,
		prevRightCount,
		rightCount,
	} = useMemo(
		() => calculateFeedingCounts(sessions, comparisonSessions),
		[sessions, comparisonSessions],
	);

	if (sessions.length === 0) return null;

	return (
		<StatsCard
			title={
				<fbt desc="Title for the total number of feedings statistics card">
					Total Feedings
				</fbt>
			}
		>
			<StatHeadline
				comparison={
					comparisonSessions !== undefined && (
						<ComparisonValue
							current={sessions.length}
							previous={comparisonSessions.length}
						/>
					)
				}
				value={sessions.length}
			/>
			<StatBreakdownRow
				className="mt-1"
				label={
					<fbt desc="Label for the total number of feedings on the left breast">
						Left Breast
					</fbt>
				}
				value={
					<>
						<span className="text-left-breast-dark">{leftCount}</span>
						{prevLeftCount !== undefined && (
							<ComparisonValue current={leftCount} previous={prevLeftCount} />
						)}
					</>
				}
			/>
			<StatBreakdownRow
				label={
					<fbt desc="Label for the total number of feedings on the right breast">
						Right Breast
					</fbt>
				}
				value={
					<>
						<span className="text-right-breast-dark">{rightCount}</span>
						{prevRightCount !== undefined && (
							<ComparisonValue current={rightCount} previous={prevRightCount} />
						)}
					</>
				}
			/>
			{(bottleCount > 0 || Boolean(prevBottleCount)) && (
				<StatBreakdownRow
					label={
						<fbt desc="Label for the total number of bottle feedings">
							Bottle
						</fbt>
					}
					value={
						<>
							<span>{bottleCount}</span>
							{prevBottleCount !== undefined && (
								<ComparisonValue
									current={bottleCount}
									previous={prevBottleCount}
								/>
							)}
						</>
					}
				/>
			)}
		</StatsCard>
	);
}
