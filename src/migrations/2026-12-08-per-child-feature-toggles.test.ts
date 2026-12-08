import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { perChildFeatureTogglesMigration } from './2026-12-08-per-child-feature-toggles';

function createStoreWithProfiles() {
	const store = createStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'noam', { name: 'Noam' });
	return store;
}

describe('perChildFeatureTogglesMigration', () => {
	it('copies a disabled showFeeding value onto every child', () => {
		const store = createStoreWithProfiles();
		store.setValue('showFeeding', false);

		expect(perChildFeatureTogglesMigration.migrate(store)).toBe(true);

		expect(store.getRow(TABLE_IDS.PROFILES, 'ada')).toEqual({
			name: 'Ada',
			trackDiapers: true,
			trackFeeding: false,
		});
		expect(store.getRow(TABLE_IDS.PROFILES, 'noam')).toEqual({
			name: 'Noam',
			trackDiapers: true,
			trackFeeding: false,
		});
		expect(store.hasValue('showFeeding')).toBe(false);
	});

	it('enables feeding when showFeeding was never set', () => {
		const store = createStoreWithProfiles();

		perChildFeatureTogglesMigration.migrate(store);

		expect(store.getCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding')).toBe(true);
	});

	it('keeps toggles that are already set and is idempotent', () => {
		const store = createStoreWithProfiles();
		store.setCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding', true);
		store.setCell(TABLE_IDS.PROFILES, 'ada', 'trackDiapers', false);
		store.setValue('showFeeding', false);

		perChildFeatureTogglesMigration.migrate(store);

		expect(store.getRow(TABLE_IDS.PROFILES, 'ada')).toEqual({
			name: 'Ada',
			trackDiapers: false,
			trackFeeding: true,
		});
		expect(perChildFeatureTogglesMigration.migrate(store)).toBe(false);
	});
});
