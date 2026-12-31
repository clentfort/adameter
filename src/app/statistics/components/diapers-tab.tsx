'use client';

import type { StatisticsRange } from '../hooks/use-statistics-range-data';
import { useDiaperChangesSnapshot } from '@/hooks/use-diaper-changes';
import { useStatisticsRangeData } from '../hooks/use-statistics-range-data';
import { hasPottyHit } from '../utils/potty';
import AvgDiaperChangesStats from './avg-diaper-changes-stats';
import DiaperActivity from './diaper-activity';
import DiaperRecords from './diaper-records';
import NoDataMessage from './no-data-message';
import PottyRecords from './potty-records';
import PottySuccessStats from './potty-success-stats';
import StatsGrid from './stats-grid';
import TimeBetweenDiaperChangesStats from './time-between-diaper-changes-stats';
import TotalDiaperChangesStats from './total-diaper-changes-stats';

export default function DiapersTab({ primary, secondary }: StatisticsRange) {
	const changes = useDiaperChangesSnapshot();
	const { comparison, current } = useStatisticsRangeData({
		getTimestamp,
		items: changes,
		primary,
		secondary,
	});

	if (current.length === 0) {
		return (
			<NoDataMessage>
				<fbt desc="Message shown when no diaper or potty data is available for the selected time range">
					No diaper or potty data available for the selected time range.
				</fbt>
			</NoDataMessage>
		);
	}

	const usesPotty = [...current, ...(comparison ?? [])].some(hasPottyHit);

	return (
		<div className="space-y-4">
			<StatsGrid>
				<AvgDiaperChangesStats
					comparisonDiaperChanges={comparison}
					diaperChanges={current}
				/>
				<TimeBetweenDiaperChangesStats
					comparisonDiaperChanges={comparison}
					diaperChanges={current}
				/>
				<TotalDiaperChangesStats
					comparisonDiaperChanges={comparison}
					diaperChanges={current}
				/>
				{usesPotty && (
					<PottySuccessStats
						comparisonDiaperChanges={comparison}
						diaperChanges={current}
					/>
				)}
			</StatsGrid>
			<DiaperActivity
				diaperChanges={changes}
				primaryRange={primary}
				secondaryRange={secondary}
			/>
			<StatsGrid>
				<DiaperRecords diaperChanges={changes} />
				<PottyRecords diaperChanges={changes} />
			</StatsGrid>
		</div>
	);
}

function getTimestamp(change: { timestamp: string }) {
	return change.timestamp;
}
