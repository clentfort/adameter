import type { TimeRange } from '@/utils/get-range-dates';
import { isValid, parseISO, subDays } from 'date-fns';
import { fbs } from 'fbtee';
import { useId, useMemo, useState } from 'react';
import { useLanguage } from '@/contexts/i18n-context';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { getRangeDates } from '@/utils/get-range-dates';
import { useStatisticsDay } from '../hooks/use-statistics-day';

export function usePreviewPeriod(initialRange: TimeRange = '7') {
	const dayStart = useStatisticsDay();
	const [timeRange, setTimeRange] = useState(initialRange);
	const [from, setFrom] = useState(() =>
		dateToDateInputValue(subDays(new Date(dayStart), 7)),
	);
	const [to, setTo] = useState(() => dateToDateInputValue(new Date(dayStart)));
	const range = useMemo(() => {
		if (
			timeRange === 'custom' &&
			(!isValid(parseISO(from)) || !isValid(parseISO(to)) || from > to)
		)
			return null;
		return getRangeDates(timeRange, { from, to }, new Date(dayStart));
	}, [dayStart, from, timeRange, to]);
	return { dayStart, from, range, setFrom, setTimeRange, setTo, timeRange, to };
}

const fieldClass =
	'min-h-11 min-w-0 max-w-full rounded-md border bg-background px-2 text-base focus-visible:outline-2 focus-visible:outline-ring';

export default function PeriodPicker({
	from,
	range,
	setFrom,
	setTimeRange,
	setTo,
	timeRange,
	to,
}: ReturnType<typeof usePreviewPeriod>) {
	const id = useId();
	const { locale } = useLanguage();
	const dates = new Intl.DateTimeFormat(locale.replace('_', '-'), {
		dateStyle: 'medium',
	});

	return (
		<div className="my-4 space-y-2">
			<label className="flex flex-wrap items-center gap-x-4 gap-y-1">
				<span className="font-medium">
					<fbt desc="Label for selecting the statistics date period">
						Period
					</fbt>
				</span>
				<select
					aria-describedby={id}
					className={fieldClass}
					onChange={(event) =>
						setTimeRange(event.currentTarget.value as TimeRange)
					}
					value={timeRange}
				>
					<option value="7">
						{fbs(
							'Last 7 complete days',
							'Statistics preset for the most recent seven whole days',
						)}
					</option>
					<option value="14">
						{fbs(
							'Last 14 complete days',
							'Statistics preset for the most recent fourteen whole days',
						)}
					</option>
					<option value="30">
						{fbs(
							'Last 30 complete days',
							'Statistics preset for the most recent thirty whole days',
						)}
					</option>
					<option value="all">
						{fbs('All time', 'Statistics period option without a start date')}
					</option>
					<option value="custom">
						{fbs(
							'Custom dates',
							'Statistics period option that lets you enter dates',
						)}
					</option>
				</select>
			</label>
			{timeRange === 'custom' && (
				<div className="flex flex-wrap gap-3">
					<label className="grid gap-1 text-sm">
						<fbt desc="Start date of statistics period">From</fbt>
						<input
							className={fieldClass}
							max={to || undefined}
							onChange={(event) => setFrom(event.currentTarget.value)}
							type="date"
							value={from}
						/>
					</label>
					<label className="grid gap-1 text-sm">
						<fbt desc="End date of statistics period">To</fbt>
						<input
							className={fieldClass}
							min={from || undefined}
							onChange={(event) => setTo(event.currentTarget.value)}
							type="date"
							value={to}
						/>
					</label>
				</div>
			)}
			<p className="text-sm text-muted-foreground" id={id}>
				{range ? (
					timeRange === 'all' ? (
						<fbt desc="Explains that the all-time statistics date range includes today">
							Includes today
						</fbt>
					) : (
						dates.formatRange(range.primary.from, range.primary.to)
					)
				) : (
					<fbt desc="Help when dates are empty or the start date is after the end date">
						Choose a start date and an end date on or after it.
					</fbt>
				)}
			</p>
		</div>
	);
}
