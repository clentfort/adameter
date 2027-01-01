import {
	isMigrationDeletable,
	migrateContent,
	validateRegistry,
	VERSION_TABLE_ID,
} from 'tinybase-schema-migrations';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { MIGRATION_REGISTRY } from './registry';

describe('MIGRATION_REGISTRY', () => {
	it('is valid', () => {
		expect(() => validateRegistry(MIGRATION_REGISTRY)).not.toThrow();
	});

	it('converts data with all old shapes at once', () => {
		const [tables, values] = migrateContent(
			[
				{
					[TABLE_IDS.DIAPER_CHANGES]: {
						c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00Z' },
					},
					[TABLE_IDS.DIAPER_PRODUCTS]: {
						p1: { costPerDiaper: 0.3, name: 'A', profileId: 'kid' },
					},
					[TABLE_IDS.FEEDING_SESSIONS]: {
						f1: {
							breast: 'left',
							durationInSeconds: 60,
							startTime: '2026-03-01T10:00:00.000Z',
						},
					},
					[TABLE_IDS.PROFILES]: { kid: { name: 'Kid' } },
				},
				{
					feedingInProgress: JSON.stringify({
						breast: 'left',
						startTime: '2026-03-01T12:00:00.000Z',
					}),
					showFeeding: false,
				},
			],
			MIGRATION_REGISTRY,
		);

		expect(values).toEqual({});
		expect(tables[VERSION_TABLE_ID]).toEqual({ '5': { version: 5 } });
		expect(
			tables[TABLE_IDS.DIAPER_PURCHASES]['estimated-p1'],
		).not.toHaveProperty('profileId');
		expect(tables[TABLE_IDS.PROFILES].kid.trackFeeding).toBe(false);
		expect(tables[TABLE_IDS.FEEDING_SESSIONS].f1.type).toBe('breast');
		expect(tables[TABLE_IDS.ACTIVE_SESSIONS]['feeding:kid']).toBeDefined();
	});

	it('flags migrations that may be deleted after a month', () => {
		const [first] = MIGRATION_REGISTRY.migrations;
		expect(isMigrationDeletable(first, new Date('2026-12-20'))).toBe(false);
		expect(isMigrationDeletable(first, new Date('2027-01-15'))).toBe(true);
	});
});
