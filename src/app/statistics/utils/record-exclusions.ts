import type { Event } from '@/types/event';
import { getDayKey } from './group-by-day';

export function getRecordExclusions(
	events: readonly Event[],
	todayKey: string,
) {
	const ranges = events.flatMap((event) => {
		if (!event.excludeFromRecords) return [];
		const from = getDayKey(event.startDate);
		if (!from) return [];
		const to =
			event.type === 'point'
				? from
				: event.endDate
					? getDayKey(event.endDate)
					: todayKey;
		return to && from <= to ? [{ from, to }] : [];
	});

	return {
		overlaps(start: string, end = start) {
			if (!ranges.length) return false;
			const first = getDayKey(start);
			const last = end === start ? first : getDayKey(end);
			return (
				first !== undefined &&
				last !== undefined &&
				ranges.some(({ from, to }) => first <= to && last >= from)
			);
		},
	};
}

export type RecordExclusions = ReturnType<typeof getRecordExclusions>;
