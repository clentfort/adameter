'use client';

import type { DiaperChange } from '@/types/diaper';
import type { DateRange } from '@/utils/get-range-dates';
import type { ExcludedDays } from '../utils/excluded-days';
import { eachDayOfInterval } from 'date-fns';
import { fbs, fbt } from 'fbtee';
import { useMemo } from 'react';
import { bucketByDay } from '@/app/statistics/utils/bucket-by-day';
import { resolveChartStartDate } from '@/app/statistics/utils/resolve-chart-start-date';
import BarChart from '@/components/charts/bar-chart';
import { useShowComparisonCharts } from '@/hooks/use-show-comparison-charts';
import { getChartDayMasks } from '../utils/chart-day-masks';
import ChartExclusionNote from './chart-exclusion-note';

interface DiaperPottyActivityChartProps {
	className?: string;
	diaperChanges: DiaperChange[];
	excludedDays?: ExcludedDays;
	primaryRange: DateRange;
	secondaryRange?: DateRange;
}

const COLORS = {
	stool: '#92400e', // brown
	urine: '#eab308', // yellow
};

export default function DiaperPottyActivityChart({
	className,
	diaperChanges,
	excludedDays,
	primaryRange,
	secondaryRange,
}: DiaperPottyActivityChartProps) {
	const [showComparisonCharts] = useShowComparisonCharts();

	const { datasets, hasPrimaryExclusions, hasSecondaryExclusions, labels } =
		useMemo(() => {
			const effectivePrimaryFrom = resolveChartStartDate(
				primaryRange.from,
				diaperChanges,
				(c) => c.timestamp,
			);

			const primaryDays = eachDayOfInterval({
				end: primaryRange.to,
				start: effectivePrimaryFrom,
			});
			const secondaryDays =
				secondaryRange && showComparisonCharts
					? eachDayOfInterval({
							end: secondaryRange.to,
							start: secondaryRange.from,
						})
					: [];
			const {
				hasPrimaryExclusions,
				hasSecondaryExclusions,
				labels,
				primaryMask,
				secondaryMask,
			} = getChartDayMasks(primaryDays, secondaryDays, excludedDays);

			const primaryBuckets = bucketByDay(
				diaperChanges,
				primaryDays,
				(c) => c.timestamp,
				() => ({
					diaperStool: 0,
					diaperUrine: 0,
					pottyStool: 0,
					pottyUrine: 0,
				}),
				(acc, change) => {
					if (change.containsUrine) acc.diaperUrine++;
					if (change.containsStool) acc.diaperStool++;
					if (change.pottyUrine) acc.pottyUrine++;
					if (change.pottyStool) acc.pottyStool++;
				},
			);

			const primaryDiaperUrineData = primaryBuckets.map((b, index) =>
				primaryMask[index] ? null : b.diaperUrine,
			);
			const primaryDiaperStoolData = primaryBuckets.map((b, index) =>
				primaryMask[index] ? null : b.diaperStool,
			);
			const primaryPottyUrineData = primaryBuckets.map((b, index) =>
				primaryMask[index] ? null : b.pottyUrine,
			);
			const primaryPottyStoolData = primaryBuckets.map((b, index) =>
				primaryMask[index] ? null : b.pottyStool,
			);

			const datasets = [];

			const isDark =
				typeof window !== 'undefined' &&
				document.documentElement.classList.contains('dark');
			const segmentBorderColor = isDark ? '#f4f4f5' : '#18181b';

			if (secondaryDays.length) {
				const secondaryBuckets = bucketByDay(
					diaperChanges,
					secondaryDays,
					(c) => c.timestamp,
					() => ({ diaper: 0, potty: 0 }),
					(acc, change) => {
						if (change.containsUrine || change.containsStool) acc.diaper++;
						if (change.pottyUrine || change.pottyStool) acc.potty++;
					},
				);

				const secondaryDiaperData = secondaryBuckets.map((b, index) =>
					secondaryMask[index] ? null : -b.diaper,
				);
				const secondaryPottyData = secondaryBuckets.map((b, index) =>
					secondaryMask[index] ? null : -b.potty,
				);

				datasets.push(
					{
						backgroundColor: '#94a3b8', // slate-400
						borderColor: segmentBorderColor,
						borderWidth: 1,
						data: secondaryDiaperData,
						label: fbs('Diaper (Prev)', 'Label for comparison diaper count'),
						stack: 'comparison',
					},
					{
						backgroundColor: '#cbd5e1', // slate-300
						borderColor: segmentBorderColor,
						borderWidth: 1,
						data: secondaryPottyData,
						label: fbs('Potty (Prev)', 'Label for comparison potty count'),
						stack: 'comparison',
					},
				);
			}

			datasets.push(
				{
					backgroundColor: COLORS.urine,
					borderColor: segmentBorderColor,
					borderWidth: 1,
					data: primaryDiaperUrineData,
					label: fbs('Diaper Pee', 'Label for diaper urine count in chart'),
					stack: 'primary',
				},
				{
					backgroundColor: COLORS.urine,
					borderColor: segmentBorderColor,
					borderWidth: 1,
					data: primaryPottyUrineData,
					label: fbs('Potty Pee', 'Label for potty urine count in chart'),
					stack: 'primary',
				},
				{
					backgroundColor: COLORS.stool,
					borderColor: segmentBorderColor,
					borderWidth: 1,
					data: primaryDiaperStoolData,
					label: fbs('Diaper Poo', 'Label for diaper stool count in chart'),
					stack: 'primary',
				},
				{
					backgroundColor: COLORS.stool,
					borderColor: segmentBorderColor,
					borderWidth: 1,
					data: primaryPottyStoolData,
					label: fbs('Potty Poo', 'Label for potty stool count in chart'),
					stack: 'primary',
				},
			);

			return { datasets, hasPrimaryExclusions, hasSecondaryExclusions, labels };
		}, [
			diaperChanges,
			primaryRange,
			secondaryRange,
			showComparisonCharts,
			excludedDays,
		]);

	return (
		<div className={className}>
			<BarChart
				absYLabels={true}
				datasets={datasets}
				emptyStateMessage={fbt(
					'No data available for the selected range.',
					'Empty state message for diaper and potty activity chart',
				)}
				grouped={false}
				labels={labels}
				title={fbt(
					'Diaper & Potty Activity',
					'Title for diaper and potty activity chart',
				)}
				tooltipLabelFormatter={(context) => {
					let label = context.dataset.label || '';
					if (label) {
						label += ': ';
					}
					if (context.parsed.y !== null) {
						label += Math.abs(context.parsed.y).toString();
					}
					return label;
				}}
				xAxisLabel={fbt('Date', 'X-axis label for charts')}
				yAxisLabel={fbt('Count', 'Y-axis label for counts')}
				yAxisUnit=""
			/>
			<ChartExclusionNote
				primary={hasPrimaryExclusions}
				secondary={hasSecondaryExclusions}
			/>
		</div>
	);
}
