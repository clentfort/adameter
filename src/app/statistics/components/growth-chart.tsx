'use client';

import type { GrowthMeasurement } from '@/types/growth';
import type {
	GrowthMetricField,
	GrowthStandards,
} from '../utils/growth-chart-data';
import type { MetricColor } from './growth-metric-card';
import { startOfDay } from 'date-fns';
import { useEffect, useMemo, useState } from 'react';
import GrowthMetricCard from '@/app/statistics/components/growth-metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useProfile } from '@/hooks/use-profile';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { getGrowthChartData } from '../utils/growth-chart-data';

interface GrowthChartProps {
	flat?: boolean;
	measurements: readonly GrowthMeasurement[];
}

const METRIC_CARD_COLORS: Record<GrowthMetricField, MetricColor> = {
	headCircumference: {
		backgroundColor: 'rgba(59, 130, 246, 0.1)',
		borderColor: '#3b82f6',
	},
	height: {
		backgroundColor: 'rgba(236, 72, 153, 0.1)',
		borderColor: '#ec4899',
	},
	weight: {
		backgroundColor: 'rgba(99, 102, 241, 0.1)',
		borderColor: '#6366f1',
	},
};

export default function GrowthChart({ flat, measurements }: GrowthChartProps) {
	const [profile] = useProfile();
	const [unitSystem] = useUnitSystem();
	const isImperial = unitSystem === 'imperial';

	const birthDate = profile?.dob;
	const dob = useMemo(
		() => (birthDate ? startOfDay(new Date(birthDate)) : null),
		[birthDate],
	);
	const sex =
		dob && !profile?.optedOut && profile?.sex
			? profile.sex === 'boy'
				? 'male'
				: 'female'
			: undefined;
	const [standards, setStandards] = useState<GrowthStandards>();
	const needStandards = !!sex && measurements.length > 0;
	useEffect(() => {
		if (!needStandards || standards) return;
		let cancelled = false;
		import('who-growth-standards').then((module) => {
			if (!cancelled) setStandards(module);
		});
		return () => {
			cancelled = true;
		};
	}, [needStandards, standards]);

	const { forecastAge, metrics } = useMemo(
		() => getGrowthChartData(measurements, dob, isImperial, sex, standards),
		[measurements, dob, isImperial, sex, standards],
	);
	if (measurements.length === 0) {
		return (
			<Card>
				<CardHeader className="p-4 pb-2">
					<CardTitle className="text-base">
						<fbt desc="Title for the growth chart card">Growth Chart</fbt>
					</CardTitle>
				</CardHeader>
				<CardContent className="p-4 pt-0">
					<p className="text-muted-foreground text-center py-8">
						<fbt desc="Message shown when no measurements are available for the growth chart">
							No measurements available. Add measurements to see the growth
							chart.
						</fbt>
					</p>
				</CardContent>
			</Card>
		);
	}

	const commonXAxisLabel = dob ? (
		<fbt desc="Label for the age axis on growth charts">Age (months)</fbt>
	) : (
		<fbt desc="Label for the date axis on charts">Date</fbt>
	);
	const commonEmptyState = (
		<fbt desc="Message shown when no data is available for a specific growth chart (e.g. no weight data)">
			No data available.
		</fbt>
	);

	const rangeLabel = (
		<fbt desc="Label for the expected growth range">
			Expected Range (3rd-97th percentile)
		</fbt>
	);

	const labels = {
		headCircumference: {
			chartTitle: (
				<fbt desc="Chart title for head circumference">Head Circumference</fbt>
			),
			datasetLabel: (
				<fbt desc="Dataset label for head circumference data in the chart legend">
					Head Circumference
				</fbt>
			),
			title: isImperial ? (
				<fbt desc="Title for the head circumference section in the growth chart in inches">
					Head Circumference (in)
				</fbt>
			) : (
				<fbt desc="Title for the head circumference section in the growth chart in centimeters">
					Head Circumference (cm)
				</fbt>
			),
			unit: isImperial ? 'in' : 'cm',
			yAxisLabel: isImperial ? (
				<fbt desc="Label for the Y-axis showing head circumference in inches">
					Head Circumference (in)
				</fbt>
			) : (
				<fbt desc="Label for the Y-axis showing head circumference in centimeters">
					Head Circumference (cm)
				</fbt>
			),
		},
		height: {
			chartTitle: <fbt desc="Chart title for height">Height</fbt>,
			datasetLabel: (
				<fbt desc="Dataset label for height data in the chart legend">
					Height
				</fbt>
			),
			title: isImperial ? (
				<fbt desc="Title for the height section in the growth chart in inches">
					Height (in)
				</fbt>
			) : (
				<fbt desc="Title for the height section in the growth chart in centimeters">
					Height (cm)
				</fbt>
			),
			unit: isImperial ? 'in' : 'cm',
			yAxisLabel: isImperial ? (
				<fbt desc="Label for the Y-axis showing height in inches">
					Height (in)
				</fbt>
			) : (
				<fbt desc="Label for the Y-axis showing height in centimeters">
					Height (cm)
				</fbt>
			),
		},
		weight: {
			chartTitle: <fbt desc="Chart title for weight">Weight</fbt>,
			datasetLabel: (
				<fbt desc="Dataset label for weight data in the chart legend">
					Weight
				</fbt>
			),
			title: isImperial ? (
				<fbt desc="Title for the weight section in the growth chart in pounds">
					Weight (lbs)
				</fbt>
			) : (
				<fbt desc="Title for the weight section in the growth chart in grams">
					Weight (g)
				</fbt>
			),
			unit: isImperial ? 'lbs' : 'g',
			yAxisLabel: isImperial ? (
				<fbt desc="Label for the Y-axis showing weight in pounds">
					Weight (lbs)
				</fbt>
			) : (
				<fbt desc="Label for the Y-axis showing weight in grams">
					Weight (g)
				</fbt>
			),
		},
	};
	return (
		<div className="space-y-4">
			{metrics.map(({ field, ...metric }) => (
				<GrowthMetricCard
					key={field}
					{...metric}
					{...labels[field]}
					color={METRIC_CARD_COLORS[field]}
					emptyStateMessage={commonEmptyState}
					flat={flat}
					forecastAge={forecastAge}
					rangeLabel={rangeLabel}
					xAxisLabel={commonXAxisLabel}
					xAxisType={dob ? 'linear' : 'time'}
				/>
			))}
		</div>
	);
}
