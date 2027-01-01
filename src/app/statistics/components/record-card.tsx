import type { JSX, ReactNode } from 'react';
import { format, isValid } from 'date-fns';
import StatsCard from './stats-card';

function formatDateRange(date?: Date, endDate?: Date): string | null {
	if (!date) return null;
	if (!isValid(date)) return null;

	if (!endDate || !isValid(endDate)) {
		return format(date, 'PP');
	}

	const startFormatted = format(date, 'PP');
	const endFormatted = format(endDate, 'PP');

	if (startFormatted === endFormatted) {
		return startFormatted;
	}

	return `${startFormatted} - ${endFormatted}`;
}

export function RecordCard({
	date,
	endDate,
	flat,
	title,
	value,
}: {
	date?: Date;
	endDate?: Date;
	flat?: boolean;
	title: ReactNode;
	value: ReactNode;
}): JSX.Element {
	const formattedDate = formatDateRange(date, endDate);

	if (flat) {
		return (
			<div className="flex items-baseline justify-between gap-4 py-2 text-sm">
				<dt>{title}</dt>
				<dd className="text-end">
					<div className="font-semibold tabular-nums">{value}</div>
					{formattedDate && (
						<div className="text-muted-foreground">{formattedDate}</div>
					)}
				</dd>
			</div>
		);
	}

	return (
		<StatsCard title={title}>
			<div className="text-2xl font-bold">{value}</div>
			{formattedDate && (
				<div className="text-sm text-muted-foreground">{formattedDate}</div>
			)}
		</StatsCard>
	);
}
