import type { Row, Table } from 'tinybase';
import type { ZodObject } from 'zod';
import { createMergeableStore } from 'tinybase';
import { createMemoryBackupStorage } from 'tinybase-schema-migrations';
import { describe, expect, it } from 'vitest';
import { createAppMigrator } from '@/lib/migrations/app-migrator';
// All exports, so that a new `STORE_VALUE_*` is noticed.
// eslint-disable-next-line import-x/no-namespace
import * as constants from '@/lib/tinybase-sync/constants';
import { sanitizeImportedRow } from '@/lib/tinybase-sync/entity-row-schemas';
import {
	getFeedingTimerRowId,
	runningFeedingSchema,
} from '@/types/active-session';
import { diaperChangeSchema, diaperProductSchema } from '@/types/diaper';
import { diaperPurchaseSchema } from '@/types/diaper-purchase';
import { eventSchema } from '@/types/event';
import { feedingSessionSchema } from '@/types/feeding';
import { growthMeasurementSchema } from '@/types/growth';
import { profileSchema } from '@/types/profile';
import { pumpingSessionSchema } from '@/types/pumping';
import { getToothRowId, toothSchema } from '@/types/teething';
import { buildSeedContent, seedStore } from '.';
import { BABY, OLDER_CHILD, TODDLER } from './children';

const { TABLE_IDS } = constants;
type TableId = (typeof TABLE_IDS)[keyof typeof TABLE_IDS];

type Shape = Pick<ZodObject, 'shape'>;

// Discriminators are literals (`values`), enums have `options`.
function getOptions(field: object): unknown[] {
	if ('options' in field && Array.isArray(field.options)) return field.options;
	if ('values' in field) return [...(field.values as Set<unknown>)];
	return [];
}

// A new table does not compile here until it has seed data or a reason not to.
const SCHEMAS: Record<TableId, Shape[] | null> = {
	// Validated below by timer row ID and kind, not as imported history.
	activeSessions: null,
	diaperChanges: [diaperChangeSchema],
	diaperProducts: [diaperProductSchema],
	diaperPurchases: [diaperPurchaseSchema],
	events: [eventSchema],
	feedingSessions: feedingSessionSchema.options,
	growthMeasurements: [growthMeasurementSchema],
	profiles: [profileSchema],
	pumpingSessions: [pumpingSessionSchema],
	teething: [toothSchema],
};

// No screen asks for a location in these tables.
const TABLES_WITHOUT_LOCATION = [
	'diaperProducts',
	'diaperPurchases',
	'growthMeasurements',
	'profiles',
	'pumpingSessions',
	'teething',
];

// Cells the app never writes, or that would change what a preview shows.
const UNSEEDED_CELLS = new Set([
	...TABLES_WITHOUT_LOCATION.flatMap((tableId) => [
		`${tableId}.locationLatitude`,
		`${tableId}.locationLongitude`,
	]),
	'diaperChanges.diaperBrand', // Deprecated.
	'profiles.birthday', // Legacy.
	'profiles.notes',
	'profiles.optedOut', // Only set when the profile setup is skipped.
	'profiles.profileId',
	'pumpingSessions.profileId', // Pumping belongs to the household.
]);

// Legacy or personal settings; the defaults are what a preview should show.
const UNSEEDED_VALUES = new Set<string>([
	constants.STORE_VALUE_DEV_MODE,
	constants.STORE_VALUE_LOCATION_TRACKING,
	constants.STORE_VALUE_PROFILE,
]);

const NOW = new Date('2027-03-15T14:30:00.000Z');
const [tables, values] = buildSeedContent(NOW);

const rowsOf = (tableId: string): Row[] =>
	Object.values((tables[tableId] ?? {}) as Table);

const rowsOfChild = (tableId: string, childId: string) =>
	rowsOf(tableId).filter((row) => row.profileId === childId);

describe('seed data', () => {
	it.each(Object.entries(SCHEMAS).filter(([, schemas]) => schemas !== null))(
		'fills every field and option of %s',
		(tableId, schemas) => {
			const rows = rowsOf(tableId);
			expect(rows).not.toHaveLength(0);

			const missing: string[] = [];
			for (const { shape } of schemas!) {
				for (const [cellId, field] of Object.entries(shape)) {
					if (cellId === 'id' || UNSEEDED_CELLS.has(`${tableId}.${cellId}`)) {
						continue;
					}
					// Flags have to be switched on somewhere, not just present.
					const used = rows
						.map((row) => row[cellId])
						.filter((cell) => cell !== undefined && cell !== false);
					if (used.length === 0) missing.push(cellId);

					// Enums and discriminators: every option has to occur.
					for (const option of getOptions(field)) {
						if (!used.includes(option as string)) {
							missing.push(`${cellId}=${String(option)}`);
						}
					}
				}
			}

			expect(missing).toEqual([]);
		},
	);

	it('sets every setting', () => {
		const valueIds = Object.entries(constants)
			.filter(([name]) => name.startsWith('STORE_VALUE_'))
			.map(([, valueId]) => valueId as string)
			.filter((valueId) => !UNSEEDED_VALUES.has(valueId));

		expect(Object.keys(values).sort()).toEqual(valueIds.sort());
	});

	it('only stores rows the app accepts unchanged', () => {
		const schemaRows = Object.entries(tables).flatMap(([tableId, table]) =>
			Object.entries(table as Table).map(([id, row]) => ({ id, row, tableId })),
		);

		for (const { id, row, tableId } of schemaRows) {
			if (tableId === TABLE_IDS.ACTIVE_SESSIONS) continue;
			expect(sanitizeImportedRow(tableId, row), id).toEqual(row);
		}
	});

	it('shows a live bottle when browsing a child who no longer tracks feeding', () => {
		const running = tables[TABLE_IDS.ACTIVE_SESSIONS];
		const rowId = getFeedingTimerRowId(BABY.id);
		expect(Object.keys(running)).toEqual([rowId]);
		expect(running[rowId]?.profileId).toBe(BABY.id);
		expect(runningFeedingSchema.parse(running[rowId])).toMatchObject({
			startTime: '2027-03-15T14:26:00.000Z',
			type: 'bottle',
		});
		expect(rowsOfChild(TABLE_IDS.ACTIVE_SESSIONS, TODDLER.id)).toHaveLength(0);
	});

	// This runs the migration engine over the full fixture, also under CI coverage.
	it('needs no migration', async () => {
		const store = createMergeableStore();
		seedStore(store, NOW);
		const { migrator } = createAppMigrator(store, createMemoryBackupStorage());

		const status = await migrator.run('test');

		expect(status.state).toBe('ready');
		expect(store.getTables()).toMatchObject(tables);
		expect(
			Object.keys(store.getTables()).filter((id) => !(id in tables)),
		).toEqual(['migrationVersions']);
	}, 15_000);

	it('seeds the same tooth for two children with distinct dates and canonical keys', () => {
		const toothId = 71;
		const older = tables.teething[getToothRowId(OLDER_CHILD.id, toothId)];
		const toddler = tables.teething[getToothRowId(TODDLER.id, toothId)];
		expect(older).toMatchObject({ profileId: OLDER_CHILD.id, toothId });
		expect(toddler).toMatchObject({ profileId: TODDLER.id, toothId });
		expect(older.date).not.toBe(toddler.date);
		expect(rowsOfChild('teething', BABY.id)).toHaveLength(0);
	});

	it('is the same every time', () => {
		expect(buildSeedContent(NOW)).toEqual([tables, values]);
	});

	it('records nothing in the future', () => {
		const times = Object.values(tables)
			.flatMap((table) => Object.values(table as Table))
			.flatMap((row) => [row.timestamp, row.startTime, row.endTime])
			.filter((time): time is string => typeof time === 'string');

		expect(times.every((time) => Date.parse(time) <= NOW.getTime())).toBe(true);
	});

	it('has a child that is done with diapers and feeding but has history', () => {
		expect(OLDER_CHILD).toMatchObject({
			trackDiapers: false,
			trackFeeding: false,
		});
		expect(rowsOfChild('diaperChanges', OLDER_CHILD.id)).not.toHaveLength(0);
		expect(rowsOfChild('feedingSessions', OLDER_CHILD.id)).not.toHaveLength(0);
	});

	it('has one child in diapers and one in diapers and fed', () => {
		expect(TODDLER).toMatchObject({ trackDiapers: true, trackFeeding: false });
		expect(BABY).toMatchObject({ trackDiapers: true, trackFeeding: true });

		const since = new Date(NOW.getTime() - 24 * 60 * 60 * 1000).toISOString();
		const recent = (tableId: string, childId: string) =>
			rowsOfChild(tableId, childId).filter(
				(row) => String(row.timestamp ?? row.startTime) > since,
			);

		expect(recent('diaperChanges', TODDLER.id)).not.toHaveLength(0);
		expect(recent('diaperChanges', BABY.id)).not.toHaveLength(0);
		expect(recent('feedingSessions', BABY.id)).not.toHaveLength(0);
		expect(recent('feedingSessions', TODDLER.id)).toHaveLength(0);
		expect(recent('diaperChanges', OLDER_CHILD.id)).toHaveLength(0);
	});
});
