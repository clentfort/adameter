import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDiaperChangesSnapshot } from '@/hooks/use-diaper-changes';
import { useDiaperProductsSnapshot } from '@/hooks/use-diaper-products';
import { useEventsSnapshot } from '@/hooks/use-events';
import { useFeedingSessionsSnapshot } from '@/hooks/use-feeding-sessions';
import { useGrowthMeasurementsSnapshot } from '@/hooks/use-growth-measurements';
import { isBreastFeedingSession } from '@/types/feeding';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import DiaperBrandStats from '../components/diaper-brand-stats';
import DiaperPottyActivityChart from '../components/diaper-potty-activity-chart';
import DiaperRecords from '../components/diaper-records';
import DiaperYearlyActivity from '../components/diaper-yearly-activity';
import FeedingActivityChart from '../components/feeding-activity-chart';
import FeedingRecords from '../components/feeding-records';
import GrowthChart from '../components/growth-chart';
import HeatMap from '../components/heat-map';
import PottyRecords from '../components/potty-records';
import YearlyActivityHeatMap from '../components/yearly-activity-heat-map';
import { filterByRange } from '../utils/filter-by-range';
import { getDayKey } from '../utils/group-by-day';
import { getRecordExclusions } from '../utils/record-exclusions';
import PeriodPicker, { usePreviewPeriod } from './period-picker';

export default function StatisticsDetails({ profile }: { profile: Profile }) {
	const changes = useDiaperChangesSnapshot();
	const products = useDiaperProductsSnapshot();
	const sessions = useFeedingSessionsSnapshot();
	const measurements = useGrowthMeasurementsSnapshot();
	const period = usePreviewPeriod();
	const { range } = period;
	const {
		filteredChanges,
		filteredSessions,
		hasNursingInRange,
		nursingSessions,
	} = useMemo(() => {
		const filteredChanges = filterByRange(
			changes,
			range?.primary,
			(change) => change.timestamp,
		);
		const filteredSessions = filterByRange(
			sessions,
			range?.primary,
			(session) => session.startTime,
		);
		return {
			filteredChanges,
			filteredSessions,
			hasNursingInRange: filteredSessions.some(isBreastFeedingSession),
			nursingSessions: sessions.filter(isBreastFeedingSession),
		};
	}, [changes, range, sessions]);

	return (
		<>
			<h2 className="text-lg font-semibold">
				<fbt desc="Heading of the selected child's detailed statistics">
					Activity, records and growth
				</fbt>
			</h2>
			<PeriodPicker {...period} />
			{range && (
				<div className="divide-y border-y">
					{filteredSessions.length > 0 && (
						<Disclosure
							label={
								<fbt desc="Details disclosure for feeding patterns within the chosen period">
									Feeding patterns
								</fbt>
							}
						>
							{hasNursingInRange && (
								<FeedingActivityChart
									primaryRange={range.primary}
									secondaryRange={range.secondary}
									sessions={nursingSessions}
								/>
							)}
							<HeatMap flat sessions={filteredSessions} />
						</Disclosure>
					)}
					{filteredChanges.length > 0 && (
						<Disclosure
							label={
								<fbt desc="Details disclosure for diaper and potty patterns within the chosen period">
									Diaper and potty activity
								</fbt>
							}
						>
							<DiaperPottyActivityChart
								diaperChanges={changes}
								primaryRange={range.primary}
								secondaryRange={range.secondary}
							/>
							{products.length > 0 && (
								<DiaperBrandStats
									diaperChanges={filteredChanges}
									products={products}
								/>
							)}
						</Disclosure>
					)}
					{!filteredSessions.length && !filteredChanges.length && (
						<p className="py-3 text-sm text-muted-foreground">
							<fbt desc="Empty child details period when there are no activity logs">
								No feeding, diaper or potty logs in this period.
							</fbt>
						</p>
					)}
				</div>
			)}
			<div className="mt-5 divide-y border-y">
				<h2 className="py-2 text-sm font-medium text-muted-foreground">
					<fbt desc="Section heading for statistics not restricted by the date period">
						Not limited by the selected dates
					</fbt>
				</h2>
				<Disclosure
					label={
						<fbt desc="Details disclosure for feeding, diaper and potty records">
							Personal records
						</fbt>
					}
				>
					<PersonalRecords
						changes={changes}
						profile={profile}
						sessions={sessions}
						todayKey={dateToDateInputValue(new Date(period.dayStart))}
					/>
				</Disclosure>
				{(sessions.length > 0 || changes.length > 0) && (
					<Disclosure
						label={
							<fbt desc="Details disclosure for yearly calendar visualizations">
								Activity calendars (past year)
							</fbt>
						}
					>
						{sessions.length > 0 && (
							<div className="space-y-2">
								<h3 className="font-medium">
									<fbt desc="Feeding calendar heading in detailed child statistics">
										Feeding
									</fbt>
								</h3>
								<YearlyActivityHeatMap
									className="px-0"
									dates={sessions.map(({ startTime }) => startTime)}
									palette="feeding"
								/>
							</div>
						)}
						{changes.length > 0 && (
							<div className="space-y-2">
								<h3 className="font-medium">
									<fbt desc="Diaper and potty calendar heading in detailed child statistics">
										Diaper and potty
									</fbt>
								</h3>
								<DiaperYearlyActivity diaperChanges={changes} flat />
							</div>
						)}
					</Disclosure>
				)}
				<Disclosure
					label={
						<fbt desc="Details disclosure for growth trends">Growth charts</fbt>
					}
				>
					{measurements.length > 0 ? (
						<GrowthChart flat measurements={measurements} />
					) : (
						<p className="text-sm text-muted-foreground">
							<fbt desc="Empty state when this child has no growth measurements">
								No growth measurements recorded.
							</fbt>
						</p>
					)}
				</Disclosure>
			</div>
		</>
	);
}

function Disclosure({
	children,
	label,
}: {
	children: ReactNode;
	label: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	return (
		<details
			className="group"
			onToggle={(event) => setOpen(event.currentTarget.open)}
		>
			<summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 font-medium hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
				{label}
				<ChevronRight
					aria-hidden="true"
					className="size-4 shrink-0 group-open:rotate-90 rtl:rotate-180"
				/>
			</summary>
			{open && <div className="min-w-0 space-y-4 pb-4 pt-1">{children}</div>}
		</details>
	);
}

function PersonalRecords({
	changes,
	profile,
	sessions,
	todayKey,
}: {
	changes: ReturnType<typeof useDiaperChangesSnapshot>;
	profile: Profile;
	sessions: ReturnType<typeof useFeedingSessionsSnapshot>;
	todayKey: string;
}) {
	const events = useEventsSnapshot();
	const birthDateKey = getDayKey(profile.dob) ?? getDayKey(profile.birthday);
	const recordExclusions = useMemo(
		() => getRecordExclusions(events, todayKey),
		[events, todayKey],
	);
	const recordSessions = useMemo(
		() =>
			sessions.filter(({ startTime }) => !recordExclusions.overlaps(startTime)),
		[recordExclusions, sessions],
	);
	const recordChanges = useMemo(
		() =>
			changes.filter(({ timestamp }) => !recordExclusions.overlaps(timestamp)),
		[changes, recordExclusions],
	);

	return (
		<>
			<p className="text-sm text-muted-foreground">
				<fbt desc="Explains exclusions specific to the personal records section">
					Daily records leave out today. Dates marked for exclusion do not count
					toward these records.
				</fbt>
			</p>
			{recordSessions.length || recordChanges.length ? (
				<dl className="divide-y border-y">
					<FeedingRecords
						birthDateKey={birthDateKey}
						flat
						recordExclusions={recordExclusions}
						sessions={recordSessions}
					/>
					<DiaperRecords
						birthDateKey={birthDateKey}
						diaperChanges={recordChanges}
						flat
					/>
					<PottyRecords
						diaperChanges={recordChanges}
						flat
						recordExclusions={recordExclusions}
					/>
				</dl>
			) : (
				<p className="text-sm text-muted-foreground">
					<fbt desc="Empty state for no eligible personal records for this child">
						No eligible records yet.
					</fbt>
				</p>
			)}
		</>
	);
}
