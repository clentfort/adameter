import type { Store } from 'tinybase';
import { parseISO } from 'date-fns';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeImportedRow } from '@/lib/tinybase-sync/entity-row-schemas';
import { profileDataSchema } from '@/types/profile';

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

// Take one snapshot for the whole story, independent of the selected profile.
export function getRecap(store: Store) {
	const family = comparison();
	const children = readChildren(store);
	const days = new Map<number, number>();
	for (const activity of activityKeys) {
		const [table, field] = activities[activity];
		store.forEachRow(table, (id) => {
			const row = store.getRow(table, id);
			const raw = row[field];
			if (
				typeof raw !== 'string' ||
				(activity === 'purchases' && row.isEstimated)
			)
				return;
			const date = parseISO(raw);
			const year = date.getFullYear();
			if (year !== YEAR && year !== YEAR - 1) return;
			if (!sanitizeImportedRow(table, row)) return;
			// Deleted profiles may leave history behind. Pumping is household-wide.
			const profileId = activity === 'pumping' ? undefined : row.profileId;
			const child =
				typeof profileId === 'string' && profileId
					? children.get(profileId)
					: undefined;
			if (profileId && !child) return;
			const period = year === YEAR ? 'current' : 'previous';
			for (const scope of [family, child]) {
				if (!scope) continue;
				const stats = scope[period];
				stats[activity]++;
				stats.total++;
				if (
					activity !== 'purchases' &&
					raw.includes('T') &&
					date.getHours() < 6
				)
					stats.night++;
			}
			if (year === YEAR) {
				const day = date.setHours(0, 0, 0, 0);
				days.set(day, (days.get(day) ?? 0) + 1);
			}
		});
	}
	let peak: { count: number; date: Date } | undefined;
	for (const [time, count] of days) {
		if (
			!peak ||
			count > peak.count ||
			(count === peak.count && time < peak.date.getTime())
		)
			peak = { count, date: new Date(time) };
	}
	const profiles = [...children.values()];
	if (!family.current.total && !profiles.some((child) => child.birthday))
		return null;
	return { children: profiles, family, peak };
}

export type Recap = NonNullable<ReturnType<typeof getRecap>>;
