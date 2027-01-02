import type { Row, Table } from 'tinybase';
import type { SeedChild } from './children';
import { BABY, OLDER_CHILD, TODDLER } from './children';
import { createRandom } from './random';
import { atMinute, randomLocation } from './time';

interface SeedEvent {
	/** Age of the child in days when the event happened. */
	age: number;
	color?: string;
	excludeFromRecords?: boolean;
	/** Makes it a period. `null` means it is still going on. */
	lengthInDays?: number | null;
	notes?: string;
	title: string;
}

const GREEN = '#10b981';
const RED = '#ef4444';
const INDIGO = '#6366f1';
const AMBER = '#f59e0b';
const VIOLET = '#8b5cf6';
const PINK = '#ec4899';

const EVENTS: [SeedChild, SeedEvent[]][] = [
	[
		OLDER_CHILD,
		[
			{ age: 42, color: GREEN, title: 'Erstes Lächeln' },
			{ age: 160, color: GREEN, title: 'Vom Bauch auf den Rücken gedreht' },
			{ age: 180, color: AMBER, notes: 'Pastinake', title: 'Erster Brei' },
			{ age: 392, color: GREEN, title: 'Erste Schritte' },
			{
				age: 400,
				color: INDIGO,
				lengthInDays: 14,
				title: 'Kita-Eingewöhnung',
			},
			{ age: 905, color: VIOLET, title: 'Erste Nacht ohne Windel' },
			{
				age: 1190,
				color: RED,
				excludeFromRecords: true,
				lengthInDays: 6,
				title: 'Windpocken',
			},
			{ age: 1270, color: PINK, title: 'Seepferdchen-Kurs begonnen' },
		],
	],
	[
		TODDLER,
		[
			{ age: 38, color: GREEN, title: 'Erstes Lächeln' },
			{ age: 61, color: RED, notes: '6-fach + Rotaviren', title: 'Impfung' },
			{ age: 210, color: GREEN, title: 'Robbt durch die Wohnung' },
			{ age: 365, color: PINK, title: 'Erster Geburtstag 🎂' },
			{
				age: 430,
				color: RED,
				excludeFromRecords: true,
				lengthInDays: 4,
				notes: 'Viel trinken anbieten. Kinderarzt sagt: abwarten.',
				title: 'Magen-Darm-Infekt',
			},
			{ age: 455, color: GREEN, title: 'Läuft frei' },
			{ age: 500, color: VIOLET, title: 'Zum ersten Mal aufs Töpfchen' },
			{
				age: 560,
				color: AMBER,
				lengthInDays: null,
				title: 'Trotzphase',
			},
		],
	],
	[
		BABY,
		[
			{ age: 0, color: PINK, title: 'Willkommen, Lotta!' },
			{ age: 5, color: INDIGO, title: 'Hebammenbesuch' },
			{ age: 31, color: RED, notes: 'Alles unauffällig', title: 'U3' },
			{ age: 44, color: GREEN, title: 'Erstes Lächeln' },
			{
				age: 49,
				color: AMBER,
				lengthInDays: 8,
				notes: 'Will dauernd trinken',
				title: 'Wachstumsschub',
			},
			{ age: 66, color: RED, title: 'Erste Impfung' },
			{ age: 68, color: INDIGO, lengthInDays: null, title: 'Babymassage-Kurs' },
		],
	],
];

export function buildEvents(now: Date): Table {
	const events: Table = {};

	for (const [child, childEvents] of EVENTS) {
		childEvents.forEach(({ age, lengthInDays, ...event }, index) => {
			if (age > child.ageInDays) return;
			const daysAgo = child.ageInDays - age;
			const random = createRandom(`event:${child.id}:${index}`);
			const start = atMinute(now, daysAgo, random.int(8 * 60, 19 * 60));
			if (start > now) start.setTime(now.getTime());

			const row: Row = {
				...event,
				profileId: child.id,
				startDate: start.toISOString(),
				type: lengthInDays === undefined ? 'point' : 'period',
			};
			if (lengthInDays && lengthInDays <= daysAgo) {
				row.endDate = atMinute(
					now,
					daysAgo - lengthInDays,
					18 * 60,
				).toISOString();
			}
			if (random.chance(0.2)) Object.assign(row, randomLocation(random));

			events[`seed-event-${child.id}-${index}`] = row;
		});
	}

	return events;
}
