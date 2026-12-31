export type Day = {
	bottles: number;
	count: number;
	date: Date;
	diapers: number[];
	feeds: number[];
};

export type Question = {
	answer: Date;
	options: Date[];
} & ({ count: number; kind: 'month' } | { day: Day; kind: 'day' });

function monthQuestion(days: Day[]): Question | undefined {
	const months = new Map<number, number>();
	for (const { count, date } of days) {
		const month = date.getMonth();
		months.set(month, (months.get(month) ?? 0) + count);
	}
	const ranked = [...months].sort((a, b) => b[1] - a[1]);
	if (ranked.length < 3 || ranked[0][1] === ranked[1][1]) return;
	const options = ranked
		.slice(0, 3)
		.map(([month]) => new Date(days[0].date.getFullYear(), month, 1));
	return {
		answer: options[0],
		count: ranked[0][1],
		kind: 'month',
		options: options.sort((a, b) => a.getTime() - b.getTime()),
	};
}

function dayQuestion(days: Day[]): Question | undefined {
	const size = (d: Day) => d.diapers.length + d.feeds.length;
	const ranked = days.filter(size).sort((a, b) => size(b) - size(a));
	const day = ranked[0];
	if (!day || size(day) < 2) return;
	// A different pair of totals makes each distractor unambiguous even if
	// several entries overlap on the timeline.
	const others = ranked.filter(
		(d) =>
			d.diapers.length !== day.diapers.length ||
			d.feeds.length !== day.feeds.length,
	);
	if (others.length < 2) return;
	const options = [day.date, others[0].date, others[1].date];
	return {
		answer: day.date,
		day,
		kind: 'day',
		options: options.sort((a, b) => a.getTime() - b.getTime()),
	};
}

export function questions(history: Map<number, Day>) {
	const days = [...history.values()].sort(
		(a, b) => a.date.getTime() - b.date.getTime(),
	);
	return { day: dayQuestion(days), month: monthQuestion(days) };
}
