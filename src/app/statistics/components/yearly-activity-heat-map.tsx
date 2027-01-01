import type { ExcludedDays } from '../utils/excluded-days';
import { cn } from 'cn';
import {
	differenceInCalendarWeeks,
	eachDayOfInterval,
	eachMonthOfInterval,
	endOfDay,
	endOfWeek,
	format,
	isWithinInterval,
	startOfDay,
	startOfWeek,
	subYears,
} from 'date-fns';
import { fbs } from 'fbtee';
import { useMemo } from 'react';

interface YearlyActivityHeatMapProps {
	className?: string;
	dates: string[];
	excludedDays?: ExcludedDays;
	palette?: 'diaper' | 'feeding';
}

const excludedCellClass =
	'border-dashed border-muted-foreground/70 bg-transparent';

const CONTRIBUTION_PALETTES = {
	diaper: {
		levelClasses: [
			'bg-muted border-border/50',
			'bg-amber-100 border-amber-200/70 dark:bg-amber-950 dark:border-amber-900',
			'bg-amber-200 border-amber-300/70 dark:bg-amber-800 dark:border-amber-700',
			'bg-amber-400 border-amber-500/70 dark:bg-amber-700 dark:border-amber-600',
			'bg-amber-600 border-amber-700/70 dark:bg-amber-500 dark:border-amber-400',
		] as const,
		todayRingClass: 'ring-1 ring-amber-700/80 dark:ring-amber-400/80',
	},
	feeding: {
		levelClasses: [
			'bg-muted border-border/50',
			'bg-left-breast/15 border-left-breast/25 dark:bg-left-breast/20 dark:border-left-breast/30',
			'bg-left-breast/30 border-left-breast/35 dark:bg-left-breast/35 dark:border-left-breast/40',
			'bg-left-breast/55 border-left-breast/60 dark:bg-left-breast/55 dark:border-left-breast/60',
			'bg-left-breast border-left-breast-dark dark:bg-left-breast dark:border-left-breast',
		] as const,
		todayRingClass:
			'ring-1 ring-left-breast-dark/80 dark:ring-left-breast-light/80',
	},
} as const;

function getContributionLevel(count: number, maxCount: number) {
	if (count === 0 || maxCount === 0) {
		return 0;
	}

	const ratio = count / maxCount;

	if (ratio <= 0.25) {
		return 1;
	}

	if (ratio <= 0.5) {
		return 2;
	}

	if (ratio <= 0.75) {
		return 3;
	}

	return 4;
}

function calculateGridTimeframes() {
	const now = new Date();
	const startDate = subYears(startOfDay(now), 1);
	const gridStart = startOfWeek(startDate, { weekStartsOn: 0 });
	const gridEnd = endOfWeek(now, { weekStartsOn: 0 });

	return { gridEnd, gridStart, now, startDate };
}

function calculateCountsByDate(
	dates: string[],
	now: Date,
	startDate: Date,
): Map<string, number> {
	return dates
		.map((value) => new Date(value))
		.filter((date) => {
			if (Number.isNaN(date.getTime())) return false;
			return isWithinInterval(date, {
				end: endOfDay(now),
				start: startDate,
			});
		})
		.reduce<Map<string, number>>((accumulator, date) => {
			const key = format(date, 'yyyy-MM-dd');
			const current = accumulator.get(key) ?? 0;
			accumulator.set(key, current + 1);
			return accumulator;
		}, new Map());
}

function calculateMonthLabels(gridStart: Date, gridEnd: Date) {
	return eachMonthOfInterval({
		end: gridEnd,
		start: gridStart,
	}).map((monthStart, index) => {
		const weekIndex = differenceInCalendarWeeks(monthStart, gridStart, {
			weekStartsOn: 0,
		});
		return {
			label: format(monthStart, 'MMM'),
			monthIndex: index,
			weekIndex: Math.max(0, weekIndex),
		};
	});
}

function calculateCells(
	gridStart: Date,
	gridEnd: Date,
	countsByDate: Map<string, number>,
	todayKey: string,
	maxCount: number,
	excludedDays?: ExcludedDays,
) {
	return eachDayOfInterval({ end: gridEnd, start: gridStart }).map((day) => {
		const key = format(day, 'yyyy-MM-dd');
		const count = countsByDate.get(key) ?? 0;
		const excluded = excludedDays?.contains(key) ?? false;
		return {
			excluded,
			isToday: key === todayKey,
			key,
			level: getContributionLevel(count, maxCount),
			title: `${format(day, 'PPP')}: ${excluded ? fbs('Excluded', 'Tooltip for excluded days in the yearly activity calendar') : count}`,
		};
	});
}

export default function YearlyActivityHeatMap({
	className,
	dates,
	excludedDays,
	palette = 'feeding',
}: YearlyActivityHeatMapProps) {
	const { levelClasses, todayRingClass } = CONTRIBUTION_PALETTES[palette];
	const { gridEnd, gridStart, now, startDate } = useMemo(
		() => calculateGridTimeframes(),
		[],
	);
	const countsByDate = useMemo(
		() => calculateCountsByDate(dates, now, startDate),
		[dates, now, startDate],
	);
	const maxCount = Math.max(0, ...countsByDate.values());
	const weekCount =
		differenceInCalendarWeeks(gridEnd, gridStart, { weekStartsOn: 0 }) + 1;
	const monthLabels = useMemo(
		() => calculateMonthLabels(gridStart, gridEnd),
		[gridStart, gridEnd],
	);
	const todayKey = format(now, 'yyyy-MM-dd');
	const cells = useMemo(
		() =>
			calculateCells(
				gridStart,
				gridEnd,
				countsByDate,
				todayKey,
				maxCount,
				excludedDays,
			),
		[gridEnd, gridStart, countsByDate, todayKey, maxCount, excludedDays],
	);

	return (
		<div className={cn('p-4 pt-0', className)}>
			<div className="overflow-x-auto pb-2">
				<div className="inline-block min-w-full">
					<div
						className="mb-1 grid gap-1 text-[11px] text-muted-foreground"
						style={{
							gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))`,
						}}
					>
						{monthLabels.map(({ label, monthIndex, weekIndex }) => (
							<span
								className="leading-none"
								key={monthIndex}
								style={{ gridColumnStart: weekIndex + 1 }}
							>
								{label}
							</span>
						))}
					</div>
					<div className="grid grid-flow-col grid-rows-7 gap-1">
						{cells.map((cell) => (
							<div
								className={cn(
									'h-3 w-3 rounded-[3px] border transition-colors',
									cell.excluded ? excludedCellClass : levelClasses[cell.level],
									cell.isToday && todayRingClass,
								)}
								data-testid={`yearly-cell-${cell.key}`}
								key={cell.key}
								title={cell.title}
							/>
						))}
					</div>
				</div>
			</div>
			<div className="mt-4 flex items-center justify-end gap-2 text-xs text-foreground">
				<span>
					<fbt desc="Legend minimum activity label">Less</fbt>
				</span>
				{levelClasses.map((levelClass, index) => (
					<div
						className={cn('h-3 w-3 rounded-[3px] border', levelClass)}
						key={index}
					/>
				))}
				<span>
					<fbt desc="Legend maximum activity label">More</fbt>
				</span>
			</div>
			{cells.some((cell) => cell.excluded) && (
				<div className="mt-1 flex items-center justify-end gap-2 text-xs">
					<span
						aria-hidden="true"
						className={cn('h-3 w-3 rounded-[3px] border', excludedCellClass)}
					/>
					<fbt desc="Legend for excluded days in the yearly activity calendar">
						Excluded days
					</fbt>
				</div>
			)}
		</div>
	);
}
