import type { Row, Table } from 'tinybase';
import type { Random } from './random';
import { getFeedingTimerRowId } from '@/types/active-session';
import { BABY, OLDER_CHILD, TODDLER } from './children';
import { createRandom } from './random';
import {
	atMinute,
	MINUTES_PER_DAY,
	minutesAfter,
	randomLocation,
	spreadOverDay,
} from './time';

/** [until age, min per day, max per day, share of bottles] */
const PHASES: [number, number, number, number][] = [
	[90, 8, 10, 0.15],
	[180, 6, 8, 0.2],
	[270, 4, 6, 0.45],
	[365, 2, 4, 0.7],
];

const NOTES = [
	'Sehr hungrig',
	'Dabei eingeschlafen',
	'Viel gespuckt',
	'Unruhig',
];

function bottle(random: Random): Row {
	const row: Row = {
		contents: random.pick([
			'breastMilk',
			'breastMilk',
			'formula',
			'mixed',
			'unspecified',
		]),
		type: 'bottle',
	};
	// The amount is optional.
	if (random.chance(0.92)) row.amount = random.int(6, 18) * 10;
	return row;
}

export function buildFeedingSessions(now: Date): Table {
	const sessions: Table = {};

	for (const child of [OLDER_CHILD, TODDLER, BABY]) {
		let lastBreast = 'right';
		for (let daysAgo = child.ageInDays; daysAgo >= 0; daysAgo--) {
			const age = child.ageInDays - daysAgo;
			const phase = PHASES.find(([until]) => age < until);
			// The oldest child was weaned early.
			if (!phase || (child === OLDER_CHILD && age >= 200)) continue;

			const [, min, max, bottleShare] = phase;
			const random = createRandom(`feeding:${child.id}:${daysAgo}`);
			const times = spreadOverDay(
				random,
				random.int(min, max),
				age < 180 ? 0 : 6 * 60,
				age < 180 ? MINUTES_PER_DAY - 45 : 21 * 60,
			);

			times.forEach((minute, index) => {
				const start = atMinute(now, daysAgo, minute);
				let row: Row;
				let duration: number;
				if (random.chance(bottleShare)) {
					row = bottle(random);
					// No duration means only the bottle itself was logged.
					duration = random.chance(0.3) ? 0 : random.int(6, 20);
				} else {
					lastBreast = lastBreast === 'left' ? 'right' : 'left';
					row = { breast: lastBreast, type: 'breast' };
					duration = random.int(6, 35);
				}
				const end = minutesAfter(start, duration);
				if (random.chance(0.02)) row.notes = random.pick(NOTES);
				if (random.chance(0.02)) Object.assign(row, randomLocation(random));

				if (end > now) return;
				sessions[`seed-feeding-${child.id}-${daysAgo}-${index}`] = {
					...row,
					endTime: end.toISOString(),
					profileId: child.id,
					startTime: start.toISOString(),
				};
			});
		}
	}

	return sessions;
}

/** Pumping belongs to the household, so it has no profile id. */
export function buildPumpingSessions(now: Date): Table {
	const sessions: Table = {};

	for (let daysAgo = 56; daysAgo >= 0; daysAgo--) {
		const random = createRandom(`pumping:${daysAgo}`);
		const times = spreadOverDay(random, random.int(1, 2), 7 * 60, 22 * 60);

		times.forEach((minute, index) => {
			const start = atMinute(now, daysAgo, minute);
			const end = minutesAfter(start, random.int(10, 25));
			// Often both sides at once, which is one session per side.
			const sides = random.chance(0.6)
				? ['left', 'right']
				: [random.pick(['left', 'right'])];

			for (const side of sides) {
				const row: Row = {
					endTime: end.toISOString(),
					side,
					startTime: start.toISOString(),
				};
				if (random.chance(0.9)) row.amount = random.int(6, 24) * 5;
				if (random.chance(0.03)) row.notes = 'Für die Nacht eingefroren';

				if (end > now) continue;
				sessions[`seed-pumping-${daysAgo}-${index}-${side}`] = row;
			}
		});
	}

	return sessions;
}

/** A bottle in progress lets reviewers try switching to a live activity. */
export function buildActiveSessions(now: Date): Table {
	return {
		[getFeedingTimerRowId(BABY.id)]: {
			contents: 'breastMilk',
			profileId: BABY.id,
			sessionId: 'seed-running-bottle',
			startTime: minutesAfter(now, -4).toISOString(),
			type: 'bottle',
		},
	};
}
