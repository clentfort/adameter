'use client';

import type { StatisticsRange } from '../hooks/use-statistics-range-data';
import { Skeleton } from '@/components/ui/skeleton';
import { useFeedingSessionsSnapshot } from '@/hooks/use-feeding-sessions';
import { isBreastFeedingSession } from '@/types/feeding';
import { useStatisticsRangeData } from '../hooks/use-statistics-range-data';
import DeferredSection from './deferred-section';
import DurationStats from './duration-stats';
import FeedingActivity from './feeding-activity';
import FeedingRecords from './feeding-records';
import FeedingsPerDayStats from './feedings-per-day-stats';
import HeatMap from './heat-map';
import NoDataMessage from './no-data-message';
import StatsGrid from './stats-grid';
import TimeBetweenStats from './time-between-stats';
import TotalDurationStats from './total-duration-stats';
import TotalFeedingsStats from './total-feedings-stats';

export default function FeedingTab({ primary, secondary }: StatisticsRange) {
	const sessions = useFeedingSessionsSnapshot();
	const { comparison, current } = useStatisticsRangeData({
		getTimestamp: getStartTime,
		items: sessions,
		primary,
		secondary,
	});

	if (current.length === 0) {
		return (
			<NoDataMessage>
				<fbt desc="Message shown when no feeding data is available for the selected time range">
					No feeding data available for the selected time range.
				</fbt>
			</NoDataMessage>
		);
	}

	// Durations describe breastfeeding; bottles only count towards frequency.
	const breastSessions = current.filter(isBreastFeedingSession);
	const comparisonBreastSessions = comparison?.filter(isBreastFeedingSession);

	return (
		<div className="space-y-4">
			<StatsGrid>
				<FeedingsPerDayStats
					comparisonSessions={comparison}
					sessions={current}
				/>
				<TimeBetweenStats comparisonSessions={comparison} sessions={current} />
				{breastSessions.length > 0 && (
					<DurationStats
						comparisonSessions={comparisonBreastSessions}
						sessions={breastSessions}
					/>
				)}
				{breastSessions.length > 0 && (
					<TotalDurationStats
						comparisonSessions={comparisonBreastSessions}
						sessions={breastSessions}
					/>
				)}
				<TotalFeedingsStats
					comparisonSessions={comparison}
					sessions={current}
				/>
			</StatsGrid>
			<DeferredSection fallback={<Skeleton className="h-64" />}>
				<FeedingActivity
					primaryRange={primary}
					secondaryRange={secondary}
					sessions={sessions}
				/>
			</DeferredSection>
			<DeferredSection fallback={<Skeleton className="h-32" />}>
				<HeatMap sessions={current} />
			</DeferredSection>
			<StatsGrid>
				<FeedingRecords sessions={sessions} />
			</StatsGrid>
		</div>
	);
}

function getStartTime(session: { startTime: string }) {
	return session.startTime;
}
