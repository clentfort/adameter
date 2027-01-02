'use client';

import type { JSX } from 'react';
import type { TimeRange } from '@/utils/get-range-dates';
import { cn } from 'cn';
import { addDays } from 'date-fns';
import { lazy, Suspense, useMemo, useState, useTransition } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useCareLayout } from '@/hooks/use-care-layout';
import { useDiaperChangesSnapshot } from '@/hooks/use-diaper-changes';
import { useDiaperProductsSnapshot } from '@/hooks/use-diaper-products';
import { useDiaperPurchasesSnapshot } from '@/hooks/use-diaper-purchases';
import { useEventsSnapshot } from '@/hooks/use-events';
import { useFeedingSessionsSnapshot } from '@/hooks/use-feeding-sessions';
import { useGrowthMeasurementsSnapshot } from '@/hooks/use-growth-measurements';
import { useProfile } from '@/hooks/use-profile';
import { isBreastFeedingSession } from '@/types/feeding';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import {
	getPurchaseAverages,
	withPurchaseCostPerDiaper,
} from '@/utils/diaper-purchase-averages';
import { getRangeDates } from '@/utils/get-range-dates';
import AvgDiaperChangesStats from './components/avg-diaper-changes-stats';
import DeferredSection from './components/deferred-section';
import DiaperActivity from './components/diaper-activity';
import DiaperCostStats from './components/diaper-cost-stats';
import DiaperRecords from './components/diaper-records';
import DurationStats from './components/duration-stats';
import FeedingActivity from './components/feeding-activity';
import FeedingRecords from './components/feeding-records';
import FeedingsPerDayStats from './components/feedings-per-day-stats';
import GrowthChart from './components/growth-chart';
import HeatMap from './components/heat-map';
import PottyRecords from './components/potty-records';
import PottySavingsStats from './components/potty-savings-stats';
import PottySuccessStats from './components/potty-success-stats';
import ReusableSavingsCard from './components/reusable-savings-card';
import TimeBetweenDiaperChangesStats from './components/time-between-diaper-changes-stats';
import TimeBetweenStats from './components/time-between-stats';
import TimeRangePicker from './components/time-range-picker';
import TotalDiaperChangesStats from './components/total-diaper-changes-stats';
import TotalDurationStats from './components/total-duration-stats';
import TotalFeedingsStats from './components/total-feedings-stats';
import { useStatisticsDay } from './hooks/use-statistics-day';
import { useStatisticsRangeData } from './hooks/use-statistics-range-data';
import { getDisposableChanges } from './utils/diaper-savings';
import { getDayKey } from './utils/group-by-day';
import { getRecordExclusions } from './utils/record-exclusions';

const PreviewStatisticsPage = lazy(() =>
	import('./preview/preview-statistics').catch(() => ({
		default: LegacyStatisticsPage,
	})),
);

export default function StatisticsPage(): JSX.Element {
	const [preview] = useCareLayout();
	if (!preview) return <LegacyStatisticsPage />;
	return (
		<Suspense fallback={<Skeleton className="h-48 w-full" />}>
			<PreviewStatisticsPage />
		</Suspense>
	);
}

function LegacyStatisticsPage(): JSX.Element {
	const diaperChanges = useDiaperChangesSnapshot();
	const storedDiaperProducts = useDiaperProductsSnapshot();
	const diaperPurchases = useDiaperPurchasesSnapshot();
	const diaperProducts = useMemo(
		() =>
			withPurchaseCostPerDiaper(
				storedDiaperProducts,
				getPurchaseAverages(diaperPurchases),
			),
		[storedDiaperProducts, diaperPurchases],
	);
	const measurements = useGrowthMeasurementsSnapshot();
	const sessions = useFeedingSessionsSnapshot();
	const events = useEventsSnapshot();
	const [profile] = useProfile();
	const birthDateKey = getDayKey(profile?.dob) ?? getDayKey(profile?.birthday);
	const dayStart = useStatisticsDay();
	const todayKey = dateToDateInputValue(new Date(dayStart));
	const recordExclusions = useMemo(
		() => getRecordExclusions(events, todayKey),
		[events, todayKey],
	);
	const recordSessions = useMemo(
		() =>
			sessions.filter(({ startTime }) => !recordExclusions.overlaps(startTime)),
		[sessions, recordExclusions],
	);
	const recordDiaperChanges = useMemo(
		() =>
			diaperChanges.filter(
				({ timestamp }) => !recordExclusions.overlaps(timestamp),
			),
		[diaperChanges, recordExclusions],
	);

	const [isPending, startTransition] = useTransition();
	const [timeRange, setTimeRange] = useState<TimeRange>('7');
	const [customRange, setCustomRange] = useState({
		from: dateToDateInputValue(addDays(new Date(), -7)),
		to: dateToDateInputValue(new Date()),
	});

	const { primary, secondary } = useMemo(
		() =>
			getRangeDates(
				timeRange,
				timeRange === 'custom' ? customRange : undefined,
				new Date(dayStart),
			),
		[timeRange, customRange, dayStart],
	);

	const {
		comparisonDiaperChanges,
		comparisonSessions,
		filteredDiaperChanges,
		filteredSessions,
	} = useStatisticsRangeData({
		diaperChanges,
		primary,
		secondary,
		sessions,
	});

	const productById = useMemo(
		() => new Map(diaperProducts.map((p) => [p.id, p])),
		[diaperProducts],
	);

	const disposableChanges = useMemo(
		() => getDisposableChanges(diaperChanges, productById),
		[diaperChanges, productById],
	);

	return (
		<div className={cn('w-full transition-opacity', isPending && 'opacity-50')}>
			<TimeRangePicker
				customRange={customRange}
				onCustomRangeChange={setCustomRange}
				onTimeRangeChange={(value) => {
					startTransition(() => {
						setTimeRange(value);
					});
				}}
				secondaryRange={secondary}
				timeRange={timeRange}
			/>

			{filteredSessions.length === 0 &&
			filteredDiaperChanges.length === 0 &&
			measurements.length === 0 ? (
				<div
					className="text-center py-8 text-muted-foreground"
					data-testid="no-data-message"
				>
					<fbt desc="Message shown when no data is available for the selected time range on the statistics page">
						No data available for the selected time range.
					</fbt>
				</div>
			) : (
				<>
					<h3 className="text-lg font-medium mt-6 mb-4">
						<fbt desc="Subtitle for the feeding statistics section">
							Feeding
						</fbt>
					</h3>
					{filteredSessions.length > 0 ? (
						<>
							<div className="grid grid-cols-2 gap-4">
								<DurationStats
									comparisonSessions={comparisonSessions?.filter(
										isBreastFeedingSession,
									)}
									sessions={filteredSessions.filter(isBreastFeedingSession)}
								/>
								<TotalDurationStats
									comparisonSessions={comparisonSessions?.filter(
										isBreastFeedingSession,
									)}
									sessions={filteredSessions.filter(isBreastFeedingSession)}
								/>
								<TimeBetweenStats
									comparisonSessions={comparisonSessions}
									sessions={filteredSessions}
								/>
								<FeedingsPerDayStats
									comparisonSessions={comparisonSessions}
									sessions={filteredSessions}
								/>
								<TotalFeedingsStats
									comparisonSessions={comparisonSessions}
									sessions={filteredSessions}
								/>
								<DeferredSection
									fallback={<Skeleton className="h-32 col-span-2" />}
								>
									<HeatMap className="col-span-2" sessions={filteredSessions} />
								</DeferredSection>
							</div>
							<DeferredSection fallback={<Skeleton className="h-64 mt-4" />}>
								<FeedingActivity
									className="mt-4"
									primaryRange={primary}
									secondaryRange={secondary}
									sessions={sessions}
								/>
							</DeferredSection>
							<div className="grid grid-cols-2 gap-4 mt-4">
								<FeedingRecords
									birthDateKey={birthDateKey}
									recordExclusions={recordExclusions}
									sessions={recordSessions}
								/>
							</div>
						</>
					) : (
						<div className="text-center py-4 text-muted-foreground">
							<fbt desc="Message shown when no feeding data is available for the selected time range">
								No feeding data available for the selected time range.
							</fbt>
						</div>
					)}

					<h3 className="text-lg font-medium mt-8 mb-4">
						<fbt desc="Subtitle for the diaper and potty statistics section">
							Diaper & Potty
						</fbt>
					</h3>
					{filteredDiaperChanges.length > 0 ? (
						<>
							<div className="grid grid-cols-2 gap-4">
								<TimeBetweenDiaperChangesStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
								<AvgDiaperChangesStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
								<TotalDiaperChangesStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
								<DiaperCostStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
									products={diaperProducts}
								/>
								<PottySavingsStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
									disposableChanges={disposableChanges}
								/>
								<PottySuccessStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
							</div>

							<DiaperActivity
								className="mt-4"
								diaperChanges={diaperChanges}
								filteredDiaperChanges={filteredDiaperChanges}
								primaryRange={primary}
								products={diaperProducts}
								secondaryRange={secondary}
							/>

							<div className="grid grid-cols-2 gap-4 mt-4">
								<DiaperRecords
									birthDateKey={birthDateKey}
									diaperChanges={recordDiaperChanges}
								/>
								<PottyRecords
									diaperChanges={recordDiaperChanges}
									recordExclusions={recordExclusions}
								/>
							</div>
						</>
					) : (
						<div className="text-center py-4 text-muted-foreground">
							<fbt desc="Message shown when no diaper or potty data is available for the selected time range">
								No diaper or potty data available for the selected time range.
							</fbt>
						</div>
					)}

					<DeferredSection fallback={<Skeleton className="h-48 mt-8" />}>
						<ReusableSavingsCard
							allDiaperChanges={diaperChanges}
							className="mt-8"
							products={diaperProducts}
						/>
					</DeferredSection>

					<h3 className="text-lg font-medium mt-8 mb-4">
						<fbt desc="Subtitle for the growth statistics section">Growth</fbt>
					</h3>
					{measurements.length > 0 ? (
						<DeferredSection
							fallback={
								<div className="space-y-4">
									<Skeleton className="h-64" />
									<Skeleton className="h-64" />
									<Skeleton className="h-64" />
								</div>
							}
						>
							<GrowthChart measurements={measurements} />
						</DeferredSection>
					) : (
						<div className="text-center py-4 text-muted-foreground">
							<fbt desc="Message shown when no growth data is available">
								No growth data available.
							</fbt>
						</div>
					)}
				</>
			)}
		</div>
	);
}
