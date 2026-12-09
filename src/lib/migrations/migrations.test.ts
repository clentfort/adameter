import type { Content } from 'tinybase';
import { createStore } from 'tinybase';
import {
	isMigrationDeletable,
	migrateContent,
	validateRegistry,
	VERSION_TABLE_ID,
} from 'tinybase-schema-migrations';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { diaperCostsToPurchases } from './001-diaper-costs-to-purchases';
import { feedingTogglePerProfile } from './002-feeding-toggle-per-profile';
import { feedingSessionType } from './003-feeding-session-type';
import { runningFeedingToActiveSession } from './004-running-feeding-to-active-session';
import { MIGRATION_REGISTRY } from './registry';

function migrate(
	migration: { migrate: (store: ReturnType<typeof createStore>) => void },
	content: Content,
): Content {
	const store = createStore().setContent(content);
	migration.migrate(store);
	const once = store.getContent();
	migration.migrate(store);
	// Every migration must be idempotent.
	expect(store.getContent()).toEqual(once);
	return once;
}

describe('diaper costs to purchases', () => {
	const changes = {
		c1: { diaperProductId: 'p1', timestamp: '2026-03-02T23:30:00.000Z' },
		c2: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' },
		c3: { diaperProductId: 'p1', timestamp: 'not a date' },
		c4: { diaperProductId: 'p2', timestamp: '2026-03-04T10:00:00.000Z' },
		c5: { diaperProductId: 'p3', timestamp: '2026-03-04T10:00:00.000Z' },
		c6: { timestamp: '2026-03-04T10:00:00.000Z' },
	};

	it('creates one estimated purchase per disposable product with changes', () => {
		const [tables] = migrate(diaperCostsToPurchases, [
			{
				[TABLE_IDS.DIAPER_CHANGES]: changes,
				[TABLE_IDS.DIAPER_PRODUCTS]: {
					p1: { costPerDiaper: 0.333, name: 'A', profileId: 'kid' },
					p2: { costPerDiaper: '0.2', isReusable: false, name: 'B' },
					p3: { costPerDiaper: 0.5, isReusable: true, name: 'Cloth' },
					p4: { costPerDiaper: 0.4, name: 'Unused' },
				},
			},
			{},
		]);

		expect(tables[TABLE_IDS.DIAPER_PURCHASES]).toEqual({
			'estimated-p1': {
				diaperCount: 2,
				diaperProductId: 'p1',
				isEstimated: true,
				profileId: 'kid',
				purchaseDate: '2026-03-01',
				totalPrice: 0.67,
			},
			'estimated-p2': {
				diaperCount: 1,
				diaperProductId: 'p2',
				isEstimated: true,
				purchaseDate: '2026-03-04',
				totalPrice: 0.2,
			},
		});
		expect(tables[TABLE_IDS.DIAPER_PRODUCTS]).toEqual({
			p1: { name: 'A', profileId: 'kid' },
			p2: { isReusable: false, name: 'B' },
			p3: { costPerDiaper: 0.5, isReusable: true, name: 'Cloth' },
			p4: { costPerDiaper: 0.4, name: 'Unused' },
		});
	});

	it('uses the local date of the earliest change', () => {
		const store = createStore().setContent([
			{
				[TABLE_IDS.DIAPER_CHANGES]: {
					c1: { diaperProductId: 'p1', timestamp: '2026-03-01T23:30:00' },
				},
				[TABLE_IDS.DIAPER_PRODUCTS]: { p1: { costPerDiaper: 1, name: 'A' } },
			},
			{},
		]);
		diaperCostsToPurchases.migrate(store);
		expect(
			store.getCell(TABLE_IDS.DIAPER_PURCHASES, 'estimated-p1', 'purchaseDate'),
		).toBe('2026-03-01');
	});

	it('ignores invalid costs and keeps existing purchases', () => {
		const [tables] = migrate(diaperCostsToPurchases, [
			{
				[TABLE_IDS.DIAPER_CHANGES]: changes,
				[TABLE_IDS.DIAPER_PRODUCTS]: {
					p1: { costPerDiaper: 0, name: 'Free' },
					p2: { costPerDiaper: 0.3, name: 'B' },
				},
				[TABLE_IDS.DIAPER_PURCHASES]: {
					'estimated-p2': {
						diaperCount: 9,
						diaperProductId: 'p2',
						isEstimated: true,
						purchaseDate: '2026-01-01',
						totalPrice: 5,
					},
				},
			},
			{},
		]);

		expect(tables[TABLE_IDS.DIAPER_PRODUCTS]).toEqual({
			p1: { costPerDiaper: 0, name: 'Free' },
			p2: { name: 'B' },
		});
		expect(tables[TABLE_IDS.DIAPER_PURCHASES]['estimated-p2'].diaperCount).toBe(
			9,
		);
	});
});

describe('feeding toggle per profile', () => {
	it('copies a disabled global toggle to every profile', () => {
		const [tables, values] = migrate(feedingTogglePerProfile, [
			{
				[TABLE_IDS.PROFILES]: {
					a: { name: 'A' },
					b: { name: 'B', trackDiapers: false, trackFeeding: true },
				},
			},
			{ currency: 'EUR', showFeeding: false },
		]);

		expect(tables[TABLE_IDS.PROFILES]).toEqual({
			a: { name: 'A', trackDiapers: true, trackFeeding: false },
			b: { name: 'B', trackDiapers: false, trackFeeding: true },
		});
		expect(values).toEqual({ currency: 'EUR' });
	});

	it('tracks feeding unless it was turned off', () => {
		for (const showFeeding of [true, undefined, 'false']) {
			const [tables] = migrate(feedingTogglePerProfile, [
				{ [TABLE_IDS.PROFILES]: { a: { name: 'A' } } },
				showFeeding === undefined ? {} : { showFeeding },
			]);
			expect(tables[TABLE_IDS.PROFILES].a.trackFeeding).toBe(true);
		}
	});
});

describe('feeding session type', () => {
	it('turns untyped sessions into breastfeeds with an end time', () => {
		const [tables] = migrate(feedingSessionType, [
			{
				[TABLE_IDS.FEEDING_SESSIONS]: {
					duration: {
						breast: 'left',
						durationInSeconds: 600,
						endTime: '2026-03-01T10:20:00.000Z',
						startTime: '2026-03-01T10:00:00.000Z',
					},
					endOnly: {
						breast: 'right',
						endTime: '2026-03-01T11:15:00.000Z',
						startTime: '2026-03-01T11:00:00.000Z',
					},
					startOnly: { breast: 'right', startTime: '2026-03-01T12:00:00.000Z' },
					textDuration: {
						breast: 'left',
						durationInSeconds: '90',
						startTime: '2026-03-01T13:00:00.000Z',
					},
					typed: {
						amount: 120,
						contents: 'formula',
						durationInSeconds: 30,
						endTime: '2026-03-01T14:00:00.000Z',
						startTime: '2026-03-01T14:00:00.000Z',
						type: 'bottle',
					},
				},
			},
			{},
		]);

		expect(tables[TABLE_IDS.FEEDING_SESSIONS]).toEqual({
			duration: {
				breast: 'left',
				endTime: '2026-03-01T10:10:00.000Z',
				startTime: '2026-03-01T10:00:00.000Z',
				type: 'breast',
			},
			endOnly: {
				breast: 'right',
				endTime: '2026-03-01T11:15:00.000Z',
				startTime: '2026-03-01T11:00:00.000Z',
				type: 'breast',
			},
			startOnly: {
				breast: 'right',
				endTime: '2026-03-01T12:00:00.000Z',
				startTime: '2026-03-01T12:00:00.000Z',
				type: 'breast',
			},
			textDuration: {
				breast: 'left',
				endTime: '2026-03-01T13:01:30.000Z',
				startTime: '2026-03-01T13:00:00.000Z',
				type: 'breast',
			},
			typed: {
				amount: 120,
				contents: 'formula',
				endTime: '2026-03-01T14:00:00.000Z',
				startTime: '2026-03-01T14:00:00.000Z',
				type: 'bottle',
			},
		});
	});
});

function feeding(value: object) {
	return { feedingInProgress: JSON.stringify(value) };
}

describe('running feeding to active session', () => {
	it('moves the running feed to the active sessions of its profile', () => {
		const [tables, values] = migrate(runningFeedingToActiveSession, [
			{ [TABLE_IDS.PROFILES]: { a: { name: 'A' }, b: { name: 'B' } } },
			feeding({
				breast: 'left',
				id: 's1',
				profileId: 'b',
				startTime: '2026-03-01T10:00:00.000Z',
			}),
		]);

		expect(tables[TABLE_IDS.ACTIVE_SESSIONS]).toEqual({
			'feeding:b': {
				breast: 'left',
				profileId: 'b',
				sessionId: 's1',
				startTime: '2026-03-01T10:00:00.000Z',
				type: 'breast',
			},
		});
		expect(values).toEqual({});
	});

	it('uses the only profile and derives a stable session id', () => {
		const [tables] = migrate(runningFeedingToActiveSession, [
			{ [TABLE_IDS.PROFILES]: { a: { name: 'A' } } },
			feeding({ breast: 'right', startTime: '2026-03-01T10:00:00.000Z' }),
		]);

		expect(tables[TABLE_IDS.ACTIVE_SESSIONS]['feeding:a']).toEqual({
			breast: 'right',
			profileId: 'a',
			sessionId: 'feeding-2026-03-01T10:00:00.000Z',
			startTime: '2026-03-01T10:00:00.000Z',
			type: 'breast',
		});
	});

	it('drops timers it cannot place and invalid JSON', () => {
		const twoProfiles = { a: { name: 'A' }, b: { name: 'B' } };
		for (const values of [
			feeding({ breast: 'left', startTime: '2026-03-01T10:00:00.000Z' }),
			{ feedingInProgress: '{not json' },
			feeding({ breast: 'middle', startTime: '2026-03-01T10:00:00.000Z' }),
		]) {
			const [tables, migratedValues] = migrate(runningFeedingToActiveSession, [
				{ [TABLE_IDS.PROFILES]: twoProfiles },
				values,
			]);
			expect(tables[TABLE_IDS.ACTIVE_SESSIONS]).toBeUndefined();
			expect(migratedValues).toEqual({});
		}
	});

	it('does not overwrite a timer that already runs', () => {
		const running = {
			breast: 'right',
			sessionId: 'new',
			startTime: '2026-03-01T11:00:00.000Z',
			type: 'breast',
		};
		const [tables] = migrate(runningFeedingToActiveSession, [
			{
				[TABLE_IDS.ACTIVE_SESSIONS]: { 'feeding:a': running },
				[TABLE_IDS.PROFILES]: { a: { name: 'A' } },
			},
			feeding({ breast: 'left', startTime: '2026-03-01T10:00:00.000Z' }),
		]);

		expect(tables[TABLE_IDS.ACTIVE_SESSIONS]).toEqual({ 'feeding:a': running });
	});
});

describe('MIGRATION_REGISTRY', () => {
	it('is valid', () => {
		expect(() => validateRegistry(MIGRATION_REGISTRY)).not.toThrow();
	});

	it('converts data with all four old shapes at once', () => {
		const [tables, values] = migrateContent(
			[
				{
					[TABLE_IDS.DIAPER_CHANGES]: {
						c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00Z' },
					},
					[TABLE_IDS.DIAPER_PRODUCTS]: {
						p1: { costPerDiaper: 0.3, name: 'A' },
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
		expect(tables[VERSION_TABLE_ID]).toEqual({ '4': { version: 4 } });
		expect(tables[TABLE_IDS.DIAPER_PURCHASES]['estimated-p1']).toBeDefined();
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
