import type { Random } from './random';
import { addMinutes, format, set, subDays } from 'date-fns';

export const MINUTES_PER_DAY = 24 * 60;

/** Local time `minute` minutes after midnight, `daysAgo` days before `now`. */
export function atMinute(now: Date, daysAgo: number, minute: number): Date {
	return set(subDays(now, daysAgo), {
		hours: Math.floor(minute / 60),
		milliseconds: 0,
		minutes: minute % 60,
		seconds: 0,
	});
}

/** ISO timestamp at local noon, as the date-only forms save it. */
export function noon(now: Date, daysAgo: number): string {
	return atMinute(now, daysAgo, 12 * 60).toISOString();
}

export function localDate(now: Date, daysAgo: number): string {
	return format(subDays(now, daysAgo), 'yyyy-MM-dd');
}

export function minutesAfter(date: Date, minutes: number): Date {
	return addMinutes(date, minutes);
}

/** `count` times in ascending order, evenly spread over `from`–`to`. */
export function spreadOverDay(
	random: Random,
	count: number,
	from: number,
	to: number,
): number[] {
	const slot = (to - from) / count;
	return Array.from(
		{ length: count },
		(_, index) =>
			from + Math.floor(index * slot) + random.int(0, Math.floor(slot) - 1),
	);
}

export function randomLocation(random: Random) {
	// Around the Brandenburg Gate.
	return {
		locationLatitude: (525_163 + random.int(-150, 150)) / 10_000,
		locationLongitude: (133_777 + random.int(-250, 250)) / 10_000,
	};
}
