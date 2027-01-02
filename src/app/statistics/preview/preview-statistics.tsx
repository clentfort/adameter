'use client';

import type { ReactNode } from 'react';
import { cn } from 'cn';
import { fbs } from 'fbtee';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import care from '@/components/care/care.module.css';
import { Skeleton } from '@/components/ui/skeleton';
import { useDiaperChangesSnapshot } from '@/hooks/use-diaper-changes';
import { useEventsSnapshot } from '@/hooks/use-events';
import { useFeedingSessionsSnapshot } from '@/hooks/use-feeding-sessions';
import { useGrowthMeasurementsSnapshot } from '@/hooks/use-growth-measurements';
import { useProfile } from '@/hooks/use-profile';
import { isBreastFeedingSession } from '@/types/feeding';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { withPurchaseCostPerDiaper } from '@/utils/diaper-purchase-averages';
import AvgDiaperChangesStats from '../components/avg-diaper-changes-stats';
import DeferredSection from '../components/deferred-section';
import DiaperActivity from '../components/diaper-activity';
import DiaperRecords from '../components/diaper-records';
import DurationStats from '../components/duration-stats';
import FeedingActivity from '../components/feeding-activity';
import FeedingRecords from '../components/feeding-records';
import FeedingsPerDayStats from '../components/feedings-per-day-stats';
import GrowthChart from '../components/growth-chart';
import HeatMap from '../components/heat-map';
import PottyRecords from '../components/potty-records';
import PottySavingsStats from '../components/potty-savings-stats';
import PottySuccessStats from '../components/potty-success-stats';
import TimeBetweenDiaperChangesStats from '../components/time-between-diaper-changes-stats';
import TimeBetweenStats from '../components/time-between-stats';
import TotalDiaperChangesStats from '../components/total-diaper-changes-stats';
import TotalDurationStats from '../components/total-duration-stats';
import TotalFeedingsStats from '../components/total-feedings-stats';
import { useHouseholdFinances } from '../hooks/use-household-finances';
import { useStatisticsRangeData } from '../hooks/use-statistics-range-data';
import { getDisposableChanges } from '../utils/diaper-savings';
import { getDayKey } from '../utils/group-by-day';
import { getRecordExclusions } from '../utils/record-exclusions';
import HouseholdCosts from './household-costs';
import PeriodPicker, { usePreviewPeriod } from './period-picker';
import styles from './statistics.module.css';

const SECTIONS = ['feeding', 'diapers', 'growth', 'money'] as const;
type SectionId = (typeof SECTIONS)[number];

// Stands in while the dates of a custom period are incomplete.
const NO_RANGE = { from: new Date(0), to: new Date(0) };

/** Everything on one page, in the order of the navigation. */
export default function PreviewStatisticsPage() {
	const view = useSearchParams()?.get('view');
	const [profile] = useProfile();
	const diaperChanges = useDiaperChangesSnapshot();
	const sessions = useFeedingSessionsSnapshot();
	const measurements = useGrowthMeasurementsSnapshot();
	const events = useEventsSnapshot();
	const finances = useHouseholdFinances();
	const period = usePreviewPeriod();
	const { dayStart, range } = period;
	const primary = range?.primary ?? NO_RANGE;
	const secondary = range?.secondary;
	const {
		comparisonDiaperChanges,
		comparisonSessions,
		filteredDiaperChanges,
		filteredSessions,
	} = useStatisticsRangeData({ diaperChanges, primary, secondary, sessions });

	// Prices come from all purchases: the children share one inventory.
	const products = useMemo(
		() =>
			withPurchaseCostPerDiaper(
				[...finances.products.values()],
				finances.averages,
			),
		[finances],
	);
	const disposableChanges = useMemo(
		() =>
			getDisposableChanges(
				finances.changes,
				new Map(products.map((product) => [product.id, product])),
			),
		[finances, products],
	);

	const birthDateKey = getDayKey(profile?.dob) ?? getDayKey(profile?.birthday);
	const todayKey = dateToDateInputValue(new Date(dayStart));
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
			diaperChanges.filter(
				({ timestamp }) => !recordExclusions.overlaps(timestamp),
			),
		[diaperChanges, recordExclusions],
	);

	const usesPotty = diaperChanges.some(
		({ pottyStool, pottyUrine }) => pottyStool || pottyUrine,
	);
	const visible: Record<SectionId, boolean> = {
		diapers: profile?.trackDiapers !== false || diaperChanges.length > 0,
		feeding: profile?.trackFeeding !== false || sessions.length > 0,
		growth: true,
		money: true,
	};

	useEffect(() => {
		if (view !== 'costs') return;
		document.getElementById('money')?.scrollIntoView?.({ block: 'start' });
	}, [view]);

	const nursing = filteredSessions.filter(isBreastFeedingSession);
	const comparisonNursing = comparisonSessions?.filter(isBreastFeedingSession);

	return (
		<div
			className={cn(styles.page, 'w-full space-y-6 pb-8')}
			data-testid="care-statistics"
		>
			<SectionIndex ids={SECTIONS.filter((id) => visible[id])} />
			<PeriodPicker {...period} />

			{visible.feeding && (
				<Section id="feeding">
					{filteredSessions.length > 0 ? (
						<>
							<div className={styles.tiles}>
								<FeedingsPerDayStats
									comparisonSessions={comparisonSessions}
									sessions={filteredSessions}
								/>
								<TimeBetweenStats
									comparisonSessions={comparisonSessions}
									sessions={filteredSessions}
								/>
								<DurationStats
									comparisonSessions={comparisonNursing}
									sessions={nursing}
								/>
								<TotalFeedingsStats
									comparisonSessions={comparisonSessions}
									sessions={filteredSessions}
								/>
								<TotalDurationStats
									comparisonSessions={comparisonNursing}
									sessions={nursing}
								/>
							</div>
							<DeferredSection fallback={<Skeleton className="h-96" />}>
								<FeedingActivity
									primaryRange={primary}
									secondaryRange={secondary}
									sessions={sessions}
								/>
							</DeferredSection>
							<DeferredSection fallback={<Skeleton className="h-56" />}>
								<HeatMap sessions={filteredSessions} />
							</DeferredSection>
						</>
					) : (
						<Empty>
							<fbt desc="Message shown when no feeding data is available for the selected time range">
								No feeding data available for the selected time range.
							</fbt>
						</Empty>
					)}
					{recordSessions.length > 0 && (
						<Records>
							<FeedingRecords
								birthDateKey={birthDateKey}
								recordExclusions={recordExclusions}
								sessions={recordSessions}
							/>
						</Records>
					)}
				</Section>
			)}

			{visible.diapers && (
				<Section id="diapers">
					{filteredDiaperChanges.length > 0 ? (
						<>
							<div className={styles.tiles}>
								<AvgDiaperChangesStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
								<TotalDiaperChangesStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
								<TimeBetweenDiaperChangesStats
									comparisonDiaperChanges={comparisonDiaperChanges}
									diaperChanges={filteredDiaperChanges}
								/>
								{usesPotty && (
									<>
										<PottySuccessStats
											comparisonDiaperChanges={comparisonDiaperChanges}
											diaperChanges={filteredDiaperChanges}
										/>
										<PottySavingsStats
											comparisonDiaperChanges={comparisonDiaperChanges}
											diaperChanges={filteredDiaperChanges}
											disposableChanges={disposableChanges}
										/>
									</>
								)}
							</div>
							<DeferredSection fallback={<Skeleton className="h-96" />}>
								<DiaperActivity
									diaperChanges={diaperChanges}
									filteredDiaperChanges={filteredDiaperChanges}
									primaryRange={primary}
									products={products}
									secondaryRange={secondary}
								/>
							</DeferredSection>
						</>
					) : (
						<Empty>
							<fbt desc="Message shown when no diaper or potty data is available for the selected time range">
								No diaper or potty data available for the selected time range.
							</fbt>
						</Empty>
					)}
					{recordChanges.length > 0 && (
						<Records>
							<DiaperRecords
								birthDateKey={birthDateKey}
								diaperChanges={recordChanges}
							/>
							{usesPotty && (
								<PottyRecords
									diaperChanges={recordChanges}
									recordExclusions={recordExclusions}
								/>
							)}
						</Records>
					)}
				</Section>
			)}

			<Section id="growth">
				{measurements.length > 0 ? (
					<DeferredSection fallback={<Skeleton className="h-96" />}>
						<div className="space-y-3">
							<GrowthChart measurements={measurements} />
						</div>
					</DeferredSection>
				) : (
					<Empty>
						<fbt desc="Empty state when this child has no growth measurements">
							No growth measurements recorded.
						</fbt>
					</Empty>
				)}
			</Section>

			<Section id="money">
				<HouseholdCosts
					dayStart={dayStart}
					model={finances}
					range={range?.primary}
				/>
			</Section>
		</div>
	);
}

function sectionTitle(id: SectionId) {
	switch (id) {
		case 'diapers':
			return (
				<fbt desc="Heading and jump link of the diaper statistics">Diapers</fbt>
			);
		case 'feeding':
			return (
				<fbt desc="Heading and jump link of the feeding statistics">
					Feeding
				</fbt>
			);
		case 'growth':
			return (
				<fbt desc="Heading and jump link of the growth statistics">Growth</fbt>
			);
		case 'money':
			return (
				<fbt desc="Heading and jump link of the household diaper costs">
					Costs
				</fbt>
			);
	}
}

/** Stays below the navigation, so every section is one tap from anywhere. */
function SectionIndex({ ids }: { ids: SectionId[] }) {
	const index = useRef<HTMLElement>(null);
	const [active, setActive] = useState<SectionId | undefined>(ids[0]);
	const key = ids.join();

	useEffect(() => {
		const elements = key
			.split(',')
			.flatMap((id) => document.getElementById(id) ?? []);
		const update = () => {
			const bottom = index.current?.getBoundingClientRect().bottom ?? 124;
			const current = elements.findLast(
				(element) => element.getBoundingClientRect().top < bottom + 32,
			);
			setActive((current ?? elements[0])?.id as SectionId | undefined);
		};
		update();
		window.addEventListener('scroll', update, { passive: true });
		return () => window.removeEventListener('scroll', update);
	}, [key]);

	return (
		<nav
			aria-label={fbs(
				'Statistics sections',
				'Accessible name of the jump links at the top of the statistics page',
			)}
			className={cn(styles.index, '-mx-4 -mt-2.5 overflow-x-auto px-3 py-1.5')}
			ref={index}
		>
			<ul className="flex justify-between gap-1">
				{ids.map((id) => (
					<li key={id}>
						<a
							aria-current={active === id}
							className={cn(styles.jump, care[id])}
							href={`#${id}`}
						>
							{sectionTitle(id)}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}

function Section({ children, id }: { children: ReactNode; id: SectionId }) {
	return (
		<section
			aria-labelledby={`${id}-heading`}
			className={cn(styles.section, care[id], 'min-w-0 space-y-2.5 pt-2')}
			id={id}
		>
			<h2
				className={cn(styles.heading, 'px-1 text-2xl font-bold tracking-tight')}
				id={`${id}-heading`}
			>
				{sectionTitle(id)}
			</h2>
			{id === 'money' && (
				<p className="-mt-2 px-1 text-sm text-muted-foreground">
					<fbt desc="Notes that the diaper costs cover the whole household">
						All children together
					</fbt>
				</p>
			)}
			{children}
		</section>
	);
}

function Records({ children }: { children: ReactNode }) {
	return (
		<div className="pt-1">
			<h3 className="px-1 pb-1.5 font-semibold">
				<fbt desc="Heading for the best and lowest days, over all time">
					Records since the start
				</fbt>
			</h3>
			<div className={styles.records}>{children}</div>
		</div>
	);
}

function Empty({ children }: { children: ReactNode }) {
	return (
		<p className={cn(styles.surface, 'p-4 text-muted-foreground')}>
			{children}
		</p>
	);
}
