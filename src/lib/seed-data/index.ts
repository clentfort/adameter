/**
 * Invented demo data for previews and local development, dated relative to
 * `now`. The same `now` always gives the same data.
 *
 * Every table, field and setting the app stores belongs in here:
 * `seed-data.test.ts` fails when one is missing.
 */
import type { MergeableStore, Row, Table, Tables, Values } from 'tinybase';
import {
	STORE_VALUE_CURRENCY,
	STORE_VALUE_SELECTED_PROFILE_ID,
	STORE_VALUE_TIME_FORMAT,
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import { BABY, SEED_CHILDREN } from './children';
import { buildDiaperTables } from './diapers';
import { buildEvents } from './events';
import {
	buildActiveSessions,
	buildFeedingSessions,
	buildPumpingSessions,
} from './feeding';
import { buildGrowthMeasurements, buildTeething } from './growth';
import { localDate } from './time';

const SEED_DEVICE_ID = 'seed-data';

function buildProfiles(now: Date): Table {
	return Object.fromEntries(
		SEED_CHILDREN.map(({ ageInDays, id, ...child }) => [
			id,
			{ ...child, dob: localDate(now, ageInDays), optedOut: false },
		]),
	);
}

function fromDevice(table: Table): Table {
	return Object.fromEntries(
		Object.entries(table).map(([id, row]) => [
			id,
			{ ...row, deviceId: SEED_DEVICE_ID } as Row,
		]),
	);
}

export function buildSeedContent(now: Date): [Tables, Values] {
	const { diaperChanges, diaperProducts, diaperPurchases } =
		buildDiaperTables(now);
	const tables: Tables = {
		[TABLE_IDS.DIAPER_CHANGES]: diaperChanges,
		[TABLE_IDS.DIAPER_PRODUCTS]: diaperProducts,
		[TABLE_IDS.DIAPER_PURCHASES]: diaperPurchases,
		[TABLE_IDS.EVENTS]: buildEvents(now),
		[TABLE_IDS.FEEDING_SESSIONS]: buildFeedingSessions(now),
		[TABLE_IDS.GROWTH_MEASUREMENTS]: buildGrowthMeasurements(now),
		[TABLE_IDS.PROFILES]: buildProfiles(now),
		[TABLE_IDS.PUMPING_SESSIONS]: buildPumpingSessions(now),
		[TABLE_IDS.TEETHING]: buildTeething(now),
	};

	return [
		{
			...Object.fromEntries(
				Object.entries(tables).map(([id, table]) => [id, fromDevice(table)]),
			),
			[TABLE_IDS.ACTIVE_SESSIONS]: buildActiveSessions(now),
		},
		{
			[STORE_VALUE_CURRENCY]: 'EUR',
			[STORE_VALUE_SELECTED_PROFILE_ID]: BABY.id,
			[STORE_VALUE_TIME_FORMAT]: '24h',
			[STORE_VALUE_UNIT_SYSTEM]: 'metric',
		},
	];
}

export function seedStore(store: MergeableStore, now: Date = new Date()): void {
	const [tables, values] = buildSeedContent(now);
	store.transaction(() => {
		store.setTables(tables);
		store.setValues(values);
	});
}
