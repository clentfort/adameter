import { createMergeableStore } from 'tinybase';
import {
	createMemoryBackupStorage,
	createMigrator,
} from 'tinybase-schema-migrations';
import { describe, expect, it } from 'vitest';
import { MIGRATION_REGISTRY } from '../registry';
import { migrate } from '../test-utils';
import { householdDiaperProducts } from './005-household-diaper-products';

describe('005 household diaper products', () => {
	it('detaches products and purchases from their child', () => {
		const purchase = {
			diaperCount: 10,
			diaperProductId: 'p1',
			purchaseDate: '2026-03-01',
			totalPrice: 3,
		};
		const [tables] = migrate(householdDiaperProducts, [
			{
				diaperProducts: {
					cloth: { isReusable: true, name: 'Cloth', profileId: 'a' },
					p1: { name: 'A', profileId: '' },
				},
				diaperPurchases: { buy: { ...purchase, profileId: 'b' } },
			},
			{},
		]);

		expect(tables).toEqual({
			diaperProducts: {
				cloth: { isReusable: true, name: 'Cloth' },
				p1: { name: 'A' },
			},
			diaperPurchases: { buy: purchase },
		});
	});

	it('changes nothing in data in the new shape', () => {
		const content = {
			diaperProducts: { p1: { name: 'A' } },
			diaperPurchases: { buy: { diaperProductId: 'p1' } },
		};
		expect(migrate(householdDiaperProducts, [content, {}])).toEqual([
			content,
			{},
		]);
	});

	it('keeps a later edit when an offline device migrates its old copy', async () => {
		let time = Date.parse('2026-12-31T10:00:00.000Z');
		const createDevice = (id: string) => {
			const store = createMergeableStore(id, () => time);
			const migrator = createMigrator({
				backups: createMemoryBackupStorage(),
				registry: MIGRATION_REGISTRY,
				store,
			});
			return { migrator, store };
		};
		const early = createDevice('early');
		const late = createDevice('late');
		early.store.setRow('diaperProducts', 'cloth', {
			isReusable: true,
			name: 'Cloth',
			profileId: 'a',
		});
		late.store.merge(early.store);

		time += 60_000;
		await early.migrator.run('local-load');
		early.store.setCell('diaperProducts', 'cloth', 'name', 'Renamed');
		time += 60_000;
		await late.migrator.run('local-load');
		late.store.merge(early.store);

		expect(late.store.getRow('diaperProducts', 'cloth')).toEqual({
			isReusable: true,
			name: 'Renamed',
		});
		expect(late.store.getContent()).toEqual(early.store.getContent());
	});
});
