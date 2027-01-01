import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import { useMemo } from 'react';
import { useLanguage } from '@/contexts/i18n-context';
import { useDiaperChangesSnapshot } from '@/hooks/use-diaper-changes';
import { useFeedingSessionsSnapshot } from '@/hooks/use-feeding-sessions';
import { getRangeDates } from '@/utils/get-range-dates';
import { useStatisticsDay } from '../hooks/use-statistics-day';
import { useStatisticsRangeData } from '../hooks/use-statistics-range-data';
import { isSavedByPotty } from '../utils/diaper-savings';

export default function StatisticsOverview({ profile }: { profile: Profile }) {
	const diaperChanges = useDiaperChangesSnapshot();
	const sessions = useFeedingSessionsSnapshot();
	const dayStart = useStatisticsDay();
	const { primary } = useMemo(
		() => getRangeDates('7', undefined, new Date(dayStart)),
		[dayStart],
	);
	const { locale } = useLanguage();
	const tag = locale.replace('_', '-');
	const dates = new Intl.DateTimeFormat(tag, { dateStyle: 'medium' });
	const numbers = new Intl.NumberFormat(tag);
	const { filteredDiaperChanges, filteredSessions } = useStatisticsRangeData({
		diaperChanges,
		primary,
		sessions,
	});
	const potty = filteredDiaperChanges.filter(isSavedByPotty).length;
	const showFeeding = profile.trackFeeding || filteredSessions.length > 0;
	const showDiapers = profile.trackDiapers || filteredDiaperChanges.length > 0;

	return (
		<section aria-labelledby="care-overview-period" className="mt-4">
			<h2 className="font-medium" id="care-overview-period">
				<fbt desc="Heading for the child statistics summary of the last seven finished days">
					Last 7 complete days
				</fbt>
			</h2>
			<p className="mt-0.5 text-sm text-muted-foreground">
				{dates.formatRange(primary.from, primary.to)}
			</p>
			{showFeeding || showDiapers ? (
				<dl className="mt-3 divide-y border-y">
					{showFeeding && (
						<Metric value={numbers.format(filteredSessions.length)}>
							<fbt desc="Number of logged feedings for one child in the statistics overview">
								Feedings
							</fbt>
						</Metric>
					)}
					{showDiapers && (
						<>
							<Metric value={numbers.format(filteredDiaperChanges.length)}>
								<fbt desc="Number of logged diaper or potty entries for one child in the statistics overview">
									Diaper and potty logs
								</fbt>
							</Metric>
							<Metric value={numbers.format(potty)}>
								<fbt desc="Number of logs where urine or stool reached the potty without the same type going into the diaper">
									Potty saves
								</fbt>
							</Metric>
						</>
					)}
				</dl>
			) : (
				<p className="pt-4 text-sm text-muted-foreground">
					<fbt desc="Empty child statistics overview when neither feeding nor diapers are tracked">
						No feeding or diaper activity to summarize.
					</fbt>
				</p>
			)}
		</section>
	);
}

function Metric({ children, value }: { children: ReactNode; value: string }) {
	return (
		<div className="flex min-h-11 items-baseline justify-between gap-5 py-2">
			<dt>{children}</dt>
			<dd className="text-3xl leading-tight font-bold tracking-tight tabular-nums">
				{value}
			</dd>
		</div>
	);
}
