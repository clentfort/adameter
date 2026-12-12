import type { Indicator } from 'who-growth-standards';
import type { GrowthMeasurement } from '@/types/growth';
import { addDays, differenceInDays, min, startOfDay } from 'date-fns';
import { cmToInches, gramsToLbs } from '@/utils/unit-conversions';

export type GrowthStandards = typeof import('who-growth-standards');
export type GrowthMetricField = 'weight' | 'height' | 'headCircumference';

interface GrowthMetricConfig {
	field: GrowthMetricField;
	indicator: Indicator;
	toImperial: (val: number) => number;
	// Factor from the WHO unit to ours (WHO weights are in kg, ours in g)
	whoUnitFactor: number;
}

const GROWTH_METRICS: readonly GrowthMetricConfig[] = [
	{
		field: 'weight',
		indicator: 'wfa',
		toImperial: gramsToLbs,
		whoUnitFactor: 1000,
	},
	{
		field: 'height',
		indicator: 'lhfa',
		toImperial: cmToInches,
		whoUnitFactor: 1,
	},
	{
		field: 'headCircumference',
		indicator: 'hcfa',
		toImperial: cmToInches,
		whoUnitFactor: 1,
	},
] as const;

// The WHO Child Growth Standards cover 0-5 years
const WHO_MAX_AGE_DAYS = 1856;

function isWithinWhoRange(ageInDays: number) {
	return ageInDays >= 0 && ageInDays <= WHO_MAX_AGE_DAYS;
}

const DAYS_PER_MONTH = 30.4375;

function sampleAges(dob: Date, first: Date, last: Date) {
	const start = differenceInDays(min([dob, first]), dob);
	const end = differenceInDays(addDays(last, 30), dob);
	const ages: number[] = [];
	for (let age = start; age < end && age <= WHO_MAX_AGE_DAYS; age += 7) {
		if (isWithinWhoRange(age)) ages.push(age);
	}
	if (isWithinWhoRange(end)) ages.push(end);
	return ages;
}

export function getGrowthChartData(
	measurements: readonly GrowthMeasurement[],
	dob: Date | null,
	isImperial: boolean,
	sex: 'male' | 'female' | undefined,
	standards?: GrowthStandards,
) {
	const sorted = measurements
		.map((measurement) => ({
			date: new Date(measurement.date),
			measurement,
		}))
		.sort((a, b) => a.date.getTime() - b.date.getTime());
	const last = sorted.at(-1);
	const lastDay = last ? startOfDay(last.date) : dob;
	const forecastAge =
		dob && lastDay
			? Math.floor(differenceInDays(lastDay, dob) / DAYS_PER_MONTH / 3) * 3 + 3
			: undefined;
	const ages =
		dob && lastDay && sorted.length && standards && sex
			? sampleAges(dob, startOfDay(sorted[0].date), lastDay)
			: [];

	const metrics = GROWTH_METRICS.map(
		({ field, indicator, toImperial, whoUnitFactor }) => {
			const display = (value: number) =>
				isImperial ? toImperial(value) : value;
			const data: { x: number; y: number }[] = [];
			let latest: { date: Date; value: number } | undefined;
			for (const { date, measurement } of sorted) {
				const value = measurement[field];
				if (value == null || value <= 0) continue;
				latest = { date, value };
				data.push({
					x: dob
						? differenceInDays(startOfDay(date), dob) / DAYS_PER_MONTH
						: date.getTime(),
					y: display(value),
				});
			}

			let percentile = null;
			if (dob && latest && standards && sex) {
				const age = differenceInDays(latest.date, dob);
				if (isWithinWhoRange(age)) {
					percentile = standards.evaluate(
						indicator,
						sex,
						latest.value / whoUnitFactor,
						age,
					).percentile;
				}
			}

			const range =
				standards && sex
					? ages.map((age) => {
							const valueAt = (p: number) =>
								display(
									standards.valueAtPercentile(indicator, sex, p, age) *
										whoUnitFactor,
								);
							return {
								x: age / DAYS_PER_MONTH,
								yMax: valueAt(97),
								yMin: valueAt(3),
							};
						})
					: [];
			return { data, field, percentile, range };
		},
	);
	return { forecastAge, metrics };
}
