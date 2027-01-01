import type { DiaperChange } from '@/types/diaper';
import { format, parseISO } from 'date-fns';
import { useMemo } from 'react';
import { groupByDay, maxEntry, minEntry } from '../utils/group-by-day';
import { RecordCard } from './record-card';

function parseDay(dayKey: string): Date {
	return parseISO(dayKey);
}

interface DiaperRecordsProps {
	birthDateKey?: string;
	diaperChanges: readonly DiaperChange[];
	flat?: boolean;
}

function calculateDiaperStats(
	diaperChanges: readonly DiaperChange[],
	todayKey: string,
	birthDateKey?: string,
) {
	const changesByDay = groupByDay(
		diaperChanges,
		(change) => change.timestamp,
		() => 0,
		(count) => count + 1,
		{ excludeDayKey: todayKey },
	);

	if (changesByDay.size === 0)
		return { fewestChanges: null, mostChanges: null };

	const mostChanges = maxEntry(changesByDay);
	const fewestChanges = minEntry(
		[...changesByDay].filter(([day]) => day !== birthDateKey),
	);

	return { fewestChanges, mostChanges };
}

export default function DiaperRecords({
	birthDateKey,
	diaperChanges = [],
	flat,
}: DiaperRecordsProps) {
	const todayKey = format(new Date(), 'yyyy-MM-dd');
	// Group changes by day
	const { fewestChanges, mostChanges } = useMemo(
		() => calculateDiaperStats(diaperChanges, todayKey, birthDateKey),
		[diaperChanges, todayKey, birthDateKey],
	);

	if (!mostChanges) return null;

	const mostChangesDate = parseDay(mostChanges[0]);

	return (
		<>
			<RecordCard
				date={mostChangesDate}
				flat={flat}
				title={
					<fbt desc="Title for the day with the most diaper changes">
						Most diaper changes in a day
					</fbt>
				}
				value={mostChanges[1]}
			/>
			{fewestChanges && (
				<RecordCard
					date={parseDay(fewestChanges[0])}
					flat={flat}
					title={
						<fbt desc="Title for the day with the fewest diaper changes">
							Fewest diaper changes in a day
						</fbt>
					}
					value={fewestChanges[1]}
				/>
			)}
		</>
	);
}
