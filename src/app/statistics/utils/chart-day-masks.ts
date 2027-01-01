import type { ExcludedDays } from './excluded-days';
import { format } from 'date-fns';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';

export function getChartDayMasks(
	primaryDays: Date[],
	secondaryDays: Date[],
	excludedDays?: ExcludedDays,
) {
	const mask = (days: Date[]) =>
		days.map(
			(day) => excludedDays?.contains(dateToDateInputValue(day)) ?? false,
		);
	const primaryMask = mask(primaryDays);
	const secondaryMask = mask(secondaryDays);
	const labels = primaryDays.map((day, index) => {
		const label = format(day, 'MMM d');
		return `${label}${primaryMask[index] ? '*' : ''}${secondaryMask[index] ? '†' : ''}`;
	});
	return {
		hasPrimaryExclusions: primaryMask.includes(true),
		hasSecondaryExclusions: secondaryMask.includes(true),
		labels,
		primaryMask,
		secondaryMask,
	};
}
