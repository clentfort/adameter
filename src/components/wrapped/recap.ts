import type { Store } from 'tinybase';
import type { Day } from './questions';
import { parseISO } from 'date-fns';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeImportedRow } from '@/lib/tinybase-sync/entity-row-schemas';
import { profileDataSchema } from '@/types/profile';
import { questions } from './questions';

export const YEAR = 2026;

// The entry date, not the date it was synced, determines its local year.
const activities = {
	diapers: [TABLE_IDS.DIAPER_CHANGES, 'timestamp'],
	events: [TABLE_IDS.EVENTS, 'startDate'],
	feeds: [TABLE_IDS.FEEDING_SESSIONS, 'startTime'],
	growth: [TABLE_IDS.GROWTH_MEASUREMENTS, 'date'],
	pumping: [TABLE_IDS.PUMPING_SESSIONS, 'startTime'],
	purchases: [TABLE_IDS.DIAPER_PURCHASES, 'purchaseDate'],
	teeth: [TABLE_IDS.TEETHING, 'date'],
} as const;

export type Activity = keyof typeof activities;
export const activityKeys = Object.keys(activities) as Activity[];

function counts() {
	return {
		bottles: 0,
		diapers: 0,
		events: 0,
		feeds: 0,
		growth: 0,
		night: 0,
		pumping: 0,
		purchases: 0,
		teeth: 0,
		total: 0,
	};
}

function comparison() {
	return { current: counts(), previous: counts() };
}

export type Comparison = ReturnType<typeof comparison>;
export type Child = Comparison & {
	birthday?: { age: number; date: Date };
	name?: string;
};

function readChildren(store: Store) {
	const children = new Map<string, Child>();
	store.forEachRow(TABLE_IDS.PROFILES, (id) => {
		const parsed = profileDataSchema.safeParse(
			store.getRow(TABLE_IDS.PROFILES, id),
		);
		if (!parsed.success) return;
		const { birthday, dob, name, optedOut } = parsed.data;
		const date = parseISO(dob || birthday || '');
		const age = YEAR - date.getFullYear();
		if (age < 0) return;
		children.set(id, {
			...comparison(),
			birthday: !optedOut && age >= 0 ? { age, date } : undefined,
			name: optedOut ? undefined : name?.trim(),
		});
	});
	return children;
}

function* entries(
	store: Store,
	children: Map<string, Child>,
	currentOnly: boolean,
) {
	for (const activity of activityKeys) {
		const [table, field] = activities[activity];
		for (const id of store.getRowIds(table)) {
			const row = store.getRow(table, id);
			const raw = row[field];
			if (
				typeof raw !== 'string' ||
				(activity === 'purchases' && row.isEstimated)
			)
				continue;
			const date = parseISO(raw);
			const year = date.getFullYear();
			if (year !== YEAR && (currentOnly || year !== YEAR - 1)) continue;
			if (!sanitizeImportedRow(table, row)) continue;
			// Deleted profiles may leave history behind. Pumping is household-wide.
			const profileId = activity === 'pumping' ? undefined : row.profileId;
			const child =
				typeof profileId === 'string' && profileId
					? children.get(profileId)
					: undefined;
			if (profileId && !child) continue;
			yield {
				activity,
				bottle: activity === 'feeds' && row.type === 'bottle',
				child,
				date,
				night:
					activity !== 'purchases' && raw.includes('T') && date.getHours() < 6,
				year,
			};
		}
	}
}

// Stop on the first match. Only build a full snapshot on play.
export function hasRecap(store: Store, replay: boolean) {
	const children = readChildren(store);
	return (
		(replay && [...children.values()].some((child) => child.birthday)) ||
		!entries(store, children, true).next().done
	);
}

// Take one snapshot for the whole story, independent of the selected profile.
export function getRecap(store: Store) {
	const family = comparison();
	const children = readChildren(store);
	const days = new Map<number, Day>();
	for (const { activity, bottle, child, date, night, year } of entries(
		store,
		children,
		false,
	)) {
		const period = year === YEAR ? 'current' : 'previous';
		for (const scope of [family, child]) {
			if (!scope) continue;
			const stats = scope[period];
			stats[activity]++;
			stats.total++;
			if (night) stats.night++;
			if (bottle) stats.bottles++;
		}
		if (year === YEAR) {
			const minutes = date.getHours() * 60 + date.getMinutes();
			const time = date.setHours(0, 0, 0, 0);
			const day: Day = days.get(time) ?? {
				bottles: 0,
				count: 0,
				date,
				diapers: [],
				feeds: [],
			};
			day.count++;
			if (bottle) day.bottles++;
			if (activity === 'diapers' || activity === 'feeds')
				day[activity].push(minutes);
			days.set(time, day);
		}
	}
	const peak = [...days.values()]
		.sort((a, b) => b.count - a.count || a.date.getTime() - b.date.getTime())
		.at(0);
	const profiles = [...children.values()];
	if (!family.current.total && !profiles.some((child) => child.birthday))
		return null;
	return { children: profiles, family, peak, quiz: questions(days) };
}

export type Recap = NonNullable<ReturnType<typeof getRecap>>;
