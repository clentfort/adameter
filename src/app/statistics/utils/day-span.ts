import type { ExcludedDays } from './excluded-days';
import { differenceInCalendarDays } from 'date-fns';

/** Number of included calendar days spanned by the timestamps, inclusive. */
export function getDaySpan(
	timestamps: readonly (string | number | Date)[],
	excludedDays?: ExcludedDays,
): number {
	let first = Infinity;
	let last = -Infinity;
	for (const timestamp of timestamps) {
		const time = new Date(timestamp).getTime();
		if (!Number.isFinite(time)) continue;
		first = Math.min(time, first);
		last = Math.max(time, last);
	}
	if (first > last) return 1;
	const oldest = new Date(first);
	const newest = new Date(last);
	return Math.max(
		1,
		differenceInCalendarDays(newest, oldest) +
			1 -
			(excludedDays?.countBetween(oldest, newest) ?? 0),
	);
}
