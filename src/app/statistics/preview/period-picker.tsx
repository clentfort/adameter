import type { TimeRange } from '@/utils/get-range-dates';
import { isValid, parseISO, subDays } from 'date-fns';
import { fbs } from 'fbtee';
import { useId, useMemo, useState } from 'react';
import { useLanguage } from '@/contexts/i18n-context';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { getRangeDates } from '@/utils/get-range-dates';
import { useStatisticsDay } from '../hooks/use-statistics-day';
import styles from './statistics.module.css';

export function usePreviewPeriod() {
	const dayStart = useStatisticsDay();
	const [timeRange, setTimeRange] = useState<TimeRange>('7');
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
	'min-h-11 w-full min-w-0 rounded-xl bg-(--care-surface) px-3 text-base focus-visible:outline-2 focus-visible:outline-ring';

/** The one period of the page. Always visible options, no menu to open. */
export default function PeriodPicker({
	from,
	range,
	setFrom,
	setTimeRange,
	setTo,
	timeRange,
	to,
}: ReturnType<typeof usePreviewPeriod>) {
	const name = useId();
	const { locale } = useLanguage();
	const dates = new Intl.DateTimeFormat(locale.replace('_', '-'), {
		day: 'numeric',
		month: 'short',
	});
	const days = (count: number) =>
		fbs(
			fbs.param('count', count) + ' days',
			'Statistics period covering the most recent whole days',
		);
	const options: { label: string; value: TimeRange }[] = [
		{ label: String(days(7)), value: '7' },
		{ label: String(days(14)), value: '14' },
		{ label: String(days(30)), value: '30' },
		{
			label: String(fbs('All', 'Statistics period without a start date')),
			value: 'all',
		},
		{
			label: String(
				fbs('Dates', 'Statistics period with a start and end date you choose'),
			),
			value: 'custom',
		},
	];

	return (
		<div className="space-y-2">
			<fieldset>
				<legend className="sr-only">
					<fbt desc="Label for selecting the statistics date period">
						Period
					</fbt>
				</legend>
				<div className={styles.period}>
					{options.map(({ label, value }) => (
						<label key={value}>
							<input
								checked={timeRange === value}
								name={name}
								onChange={() => setTimeRange(value)}
								type="radio"
							/>
							{label}
						</label>
					))}
				</div>
			</fieldset>
			{timeRange === 'custom' && (
				<div className="grid grid-cols-2 gap-3">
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
			<p className="px-1 text-sm text-muted-foreground" role="status">
				{!range ? (
					<fbt desc="Help when dates are empty or the start date is after the end date">
						Choose a start date and an end date on or after it.
					</fbt>
				) : timeRange === 'all' ? (
					<fbt desc="Explains that the all-time statistics date range includes today">
						Includes today
					</fbt>
				) : range.secondary ? (
					<fbt desc="Dates of the statistics period and of the earlier period its changes are measured against">
						<fbt:param name="period">
							{dates.formatRange(range.primary.from, range.primary.to)}
						</fbt:param>,
						compared with{' '}
						<fbt:param name="earlier">
							{dates.formatRange(range.secondary.from, range.secondary.to)}
						</fbt:param>
					</fbt>
				) : (
					dates.formatRange(range.primary.from, range.primary.to)
				)}
			</p>
		</div>
	);
}
