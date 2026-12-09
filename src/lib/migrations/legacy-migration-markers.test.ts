import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { addLegacyMigrationMarkers } from './legacy-migration-markers';

describe('addLegacyMigrationMarkers', () => {
	it('marks every legacy migration as applied and keeps existing markers', () => {
		const store = createStore().setRow(
			'_migrations',
			'2026-03-15-cleanup-junk-data',
			{ appliedAt: 5, description: 'Cleanup' },
		);

		addLegacyMigrationMarkers(store);

		expect(store.getRowIds('_migrations')).toHaveLength(13);
		expect(store.getRow('_migrations', '2026-03-15-cleanup-junk-data')).toEqual(
			{ appliedAt: 5, description: 'Cleanup' },
		);
		expect(
			store.getRow('_migrations', '2026-12-08-feeding-session-type'),
		).toEqual({ appliedAt: 0 });
	});
});
