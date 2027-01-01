import {
	differenceInCalendarDays,
	endOfDay,
	parseISO,
	startOfDay,
	subDays,
} from 'date-fns';

export type TimeRange = '7' | '14' | '30' | 'all' | 'custom';

export interface DateRange {
	from: Date;
	to: Date;
}

export function getRangeDates(
	timeRange: TimeRange,
	customRange?: { from: string; to: string },
	now = new Date(),
): { primary: DateRange; secondary?: DateRange } {
	let primary: DateRange;
	let secondary: DateRange | undefined;

	if (timeRange === 'all') {
		primary = {
			from: new Date(0), // Beginning of time
			to: endOfDay(now),
		};
		return { primary };
	}

	if (timeRange === 'custom' && customRange) {
		primary = {
			from: startOfDay(parseISO(customRange.from)),
			to: endOfDay(parseISO(customRange.to)),
		};
		const daysDiff = differenceInCalendarDays(primary.to, primary.from) + 1;
		if (daysDiff > 0) {
			secondary = {
				from: startOfDay(subDays(primary.from, daysDiff)),
				to: endOfDay(subDays(primary.from, 1)),
			};
		}
	} else {
		const daysToLookBack = Number(timeRange);
		primary = {
			from: startOfDay(subDays(now, daysToLookBack)),
			to: endOfDay(subDays(now, 1)),
		};
		secondary = {
			from: startOfDay(subDays(primary.from, daysToLookBack)),
			to: endOfDay(subDays(primary.from, 1)),
		};
	}

	return { primary, secondary };
}
