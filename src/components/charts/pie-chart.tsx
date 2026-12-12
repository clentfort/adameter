'use client';

import type { CreateChart } from './use-chart-canvas';
import Chart from 'chart.js/auto';
import { useCallback } from 'react';
import { legendLabels, useChartTheme } from './chart-theme';
import { useChartCanvas } from './use-chart-canvas';

interface PieDataset {
	backgroundColor: (string | CanvasPattern)[];
	data: number[];
	label: string;
}

interface PieChartProps {
	datasets: PieDataset[];
	emptyStateMessage: React.ReactNode;
	labels: string[];
}

export default function PieChart({
	datasets,
	emptyStateMessage,
	labels,
}: PieChartProps) {
	const theme = useChartTheme();
	const createChart = useCallback<CreateChart>(
		(ctx) => {
			return new Chart<'pie', number[]>(ctx, {
				data: {
					datasets: datasets.map((ds) => ({
						...ds,
						borderWidth: 1,
					})),
					labels,
				},
				options: {
					maintainAspectRatio: false,
					plugins: {
						legend: {
							display: true,
							labels: legendLabels(theme),
							position: 'right',
						},
						title: {
							color: theme.foreground,
							display: false,
							text: '',
						},
						tooltip: {
							callbacks: {
								label: (context) => {
									let label = context.label || '';
									if (label) {
										label += ': ';
									}
									if (context.parsed !== null) {
										label += context.parsed.toLocaleString();
									}
									return label;
								},
							},
						},
					},
					responsive: true,
				},
				type: 'pie',
			});
		},
		[datasets, labels, theme],
	);

	const { chartRef } = useChartCanvas(createChart);

	if (datasets.length === 0 || labels.length === 0) {
		return (
			<div className="text-muted-foreground text-center py-8">
				{emptyStateMessage}
			</div>
		);
	}

	return (
		<div className="h-[250px] w-full">
			<canvas ref={chartRef} role="graphics-document" />
		</div>
	);
}

export type { PieChartProps, PieDataset };
