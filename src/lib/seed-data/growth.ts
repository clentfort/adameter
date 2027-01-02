import type { Row, Table } from 'tinybase';
import type { SeedChild } from './children';
import { SEED_CHILDREN } from './children';
import { createRandom } from './random';
import { noon } from './time';

/** Typical [age in days, weight g, height cm, head circumference cm]. */
const CURVE: [number, number, number, number][] = [
	[0, 3400, 50, 35],
	[35, 4400, 54.5, 37.2],
	[75, 5500, 59, 39],
	[120, 6600, 63, 41],
	[200, 7900, 68, 43.5],
	[365, 9500, 75.5, 46],
	[730, 12_200, 87, 48.5],
	[1095, 14_500, 96, 49.8],
	[1500, 17_000, 105, 50.8],
];

/** Check-ups measure everything; in between the baby is only weighed. */
const CHECKUP_AGES = [0, 5, 31, 70, 115, 200, 360, 690, 1070];
const WEIGHING_AGES = [2, 10, 17, 24, 45, 58, 270, 460, 560, 900, 1250];

function interpolate(age: number): [number, number, number] {
	const next = CURVE.findIndex(([at]) => at >= age);
	const [toAge, ...to] = CURVE[Math.max(next, 1)];
	const [fromAge, ...from] = CURVE[Math.max(next, 1) - 1];
	const share = (age - fromAge) / (toAge - fromAge);
	return from.map((value, i) => value + (to[i] - value) * share) as [
		number,
		number,
		number,
	];
}

function measurement(child: SeedChild, age: number): Row {
	const random = createRandom(`growth:${child.id}:${age}`);
	const [weight, height, head] = interpolate(age);
	const vary = (value: number) => value * (1 + random.int(-20, 20) / 1000);
	const row: Row = {
		profileId: child.id,
		weight: Math.round(vary(weight) / 10) * 10,
	};
	if (CHECKUP_AGES.includes(age)) {
		row.headCircumference = Math.round(vary(head) * 10) / 10;
		row.height = Math.round(vary(height) * 2) / 2;
		row.notes = age === 0 ? 'Geburt' : 'Beim Kinderarzt';
	}
	return row;
}

export function buildGrowthMeasurements(now: Date): Table {
	return Object.fromEntries(
		SEED_CHILDREN.flatMap((child) =>
			[...CHECKUP_AGES, ...WEIGHING_AGES]
				.filter((age) => age <= child.ageInDays)
				.map((age) => [
					`seed-growth-${child.id}-${age}`,
					{
						...measurement(child, age),
						date: noon(now, child.ageInDays - age),
					},
				]),
		),
	);
}

/** Primary teeth (FDI numbers) and the usual age in days they come through. */
const TEETH: [number, number][] = [
	[71, 190],
	[81, 200],
	[51, 250],
	[61, 260],
	[52, 300],
	[62, 310],
	[72, 330],
	[82, 340],
	[54, 420],
	[64, 430],
	[74, 450],
	[84, 460],
	[53, 550],
	[63, 560],
	[73, 580],
	[83, 600],
	[75, 730],
	[85, 750],
	[55, 780],
	[65, 800],
];

export function buildTeething(now: Date): Table {
	return Object.fromEntries(
		SEED_CHILDREN.flatMap((child) =>
			TEETH.filter(([, age]) => age <= child.ageInDays).map(
				([toothId, age]) => [
					// The app itself uses only the tooth number, which lets siblings
					// overwrite each other. The prefix keeps all children's teeth.
					`seed-tooth-${child.id}-${toothId}`,
					{
						date: noon(now, child.ageInDays - age),
						profileId: child.id,
						toothId,
						...(toothId === 71 ? { notes: 'Der erste Zahn!' } : {}),
					},
				],
			),
		),
	);
}
