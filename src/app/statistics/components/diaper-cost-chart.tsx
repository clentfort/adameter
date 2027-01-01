'use client';

import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { ExcludedDays } from '../utils/excluded-days';
import { eachDayOfInterval } from 'date-fns';
import { fbs, fbt } from 'fbtee';
import { useMemo } from 'react';
import { bucketByDay } from '@/app/statistics/utils/bucket-by-day';
import { resolveChartStartDate } from '@/app/statistics/utils/resolve-chart-start-date';
import BarChart from '@/components/charts/bar-chart';
import { useCurrency } from '@/hooks/use-currency';
import { useShowComparisonCharts } from '@/hooks/use-show-comparison-charts';
import { getChartDayMasks } from '../utils/chart-day-masks';
import ChartExclusionNote from './chart-exclusion-note';

interface DiaperCostChartProps {
	className?: string;
	diaperChanges: DiaperChange[];
	excludedDays?: ExcludedDays;
	primaryRange: { from: Date; to: Date };
	products: DiaperProduct[];
	secondaryRange?: { from: Date; to: Date };
}

export default function DiaperCostChart({
	className,
	diaperChanges,
	excludedDays,
	primaryRange,
	products,
	secondaryRange,
}: DiaperCostChartProps) {
	const [currency] = useCurrency();
	const [showComparisonCharts] = useShowComparisonCharts();

	const productById = useMemo(
		() => new Map(products.map((p) => [p.id, p])),
		[products],
	);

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

			const productOrder = new Set<string>();

			const primaryBucketsByProduct = bucketByDay(
				diaperChanges,
				primaryDays,
				(c) => c.timestamp,
				() => new Map<string, number>(),
				(accMap, change) => {
					if (!change.diaperProductId) return;
					const product = productById.get(change.diaperProductId);
					if (!product || !product.costPerDiaper) return;
					productOrder.add(product.id);
					accMap.set(
						product.id,
						(accMap.get(product.id) || 0) + product.costPerDiaper,
					);
				},
			);

			// Map of productId -> Array of daily costs
			const primaryDataByProduct = new Map<string, number[]>();
			for (const productId of productOrder) {
				primaryDataByProduct.set(
					productId,
					new Array(primaryDays.length).fill(0),
				);
			}

			primaryBucketsByProduct.forEach((dayMap, dayIndex) => {
				dayMap.forEach((cost, productId) => {
					const data = primaryDataByProduct.get(productId);
					if (data) data[dayIndex] = cost;
				});
			});

			const datasets = [];

			// Primary datasets (one per product)
			primaryDataByProduct.forEach((data, productId) => {
				const product = productById.get(productId)!;
				datasets.push({
					backgroundColor: product.color || '#10b981',
					data: data.map((cost, index) => (primaryMask[index] ? null : cost)),
					label: product.name,
					stack: 'primary',
				});
			});

			// Secondary/Comparison (Simplified to total cost for comparison to keep it readable)
			if (secondaryDays.length) {
				const secondaryBuckets = bucketByDay(
					diaperChanges,
					secondaryDays,
					(c) => c.timestamp,
					() => ({ cost: 0 }),
					(acc, change) => {
						if (!change.diaperProductId) return;
						const product = productById.get(change.diaperProductId);
						if (!product || !product.costPerDiaper) return;
						acc.cost += product.costPerDiaper;
					},
				);

				const secondaryData = secondaryBuckets.map((b, index) =>
					secondaryMask[index] ? null : -b.cost,
				);

				datasets.push({
					backgroundColor: '#94a3b8', // slate-400
					data: secondaryData,
					label: fbs(
						'Daily Cost (Prev)',
						'Label for comparison daily cost in chart',
					),
					stack: 'comparison',
				});
			}

			return { datasets, hasPrimaryExclusions, hasSecondaryExclusions, labels };
		}, [
			diaperChanges,
			primaryRange,
			secondaryRange,
			productById,
			showComparisonCharts,
			excludedDays,
		]);

	return (
		<div className={className}>
			<BarChart
				absYLabels={true}
				datasets={datasets}
				emptyStateMessage={fbt(
					'No cost data available for the selected range.',
					'Empty state message for diaper cost chart',
				)}
				grouped={false}
				labels={labels}
				title={fbt('Diaper Cost by Product', 'Title for diaper cost chart')}
				tooltipLabelFormatter={(context) => {
					let label = context.dataset.label || '';
					if (label) {
						label += ': ';
					}
					if (context.parsed.y !== null) {
						label += `${currency}${Math.abs(context.parsed.y).toFixed(2)}`;
					}
					return label;
				}}
				xAxisLabel="Date"
				yAxisLabel={fbt(
					'Cost (' + fbt.param('currency', currency) + ')',
					'Y-axis label for diaper cost chart',
				)}
				yAxisUnit=""
			/>
			<ChartExclusionNote
				primary={hasPrimaryExclusions}
				secondary={hasSecondaryExclusions}
			/>
		</div>
	);
}
