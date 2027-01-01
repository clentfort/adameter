'use client';

import type { JSX } from 'react';
import type { TimeRange } from '@/utils/get-range-dates';
import type { StatisticsTab } from './hooks/use-statistics-tab';
import { cn } from 'cn';
import { addDays } from 'date-fns';
import { useMemo, useState, useTransition } from 'react';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { getRangeDates } from '@/utils/get-range-dates';
import CostsTab from './components/costs-tab';
import DiapersTab from './components/diapers-tab';
import FeedingTab from './components/feeding-tab';
import GrowthTab from './components/growth-tab';
import StatisticsHeader from './components/statistics-header';
import TimeRangePicker from './components/time-range-picker';
import { useStatisticsTab } from './hooks/use-statistics-tab';

export default function StatisticsPage(): JSX.Element {
	const { setTab, tab, tabs } = useStatisticsTab();
	const [isPending, startTransition] = useTransition();
	const [timeRange, setTimeRange] = useState<TimeRange>('7');
	const [customRange, setCustomRange] = useState({
		from: dateToDateInputValue(addDays(new Date(), -7)),
		to: dateToDateInputValue(new Date()),
	});

	const range = useMemo(
		() =>
			getRangeDates(
				timeRange,
				timeRange === 'custom' ? customRange : undefined,
			),
		[timeRange, customRange],
	);

	return (
		<Tabs
			className="w-full gap-0"
			onValueChange={(value) => setTab(value as StatisticsTab)}
			value={tab}
		>
			<StatisticsHeader
				rangePicker={
					// Growth always covers the whole time since birth.
					tab !== 'growth' && (
						<TimeRangePicker
							customRange={customRange}
							onCustomRangeChange={setCustomRange}
							onTimeRangeChange={(value) => {
								startTransition(() => {
									setTimeRange(value);
								});
							}}
							secondaryRange={range.secondary}
							timeRange={timeRange}
						/>
					)
				}
				tabs={tabs}
			/>
			<div className={cn('transition-opacity', isPending && 'opacity-50')}>
				<TabsContent value="feeding">
					<FeedingTab {...range} />
				</TabsContent>
				<TabsContent value="diapers">
					<DiapersTab {...range} />
				</TabsContent>
				<TabsContent value="costs">
					<CostsTab {...range} />
				</TabsContent>
				<TabsContent value="growth">
					<GrowthTab />
				</TabsContent>
			</div>
		</Tabs>
	);
}
