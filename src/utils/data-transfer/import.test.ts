import { createStore } from 'tinybase';
import { VERSION_TABLE_ID } from 'tinybase-schema-migrations';
import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';
import { importZipIntoStore, NewerBackupError } from './import';
import { createZip } from './zip';

describe('importZipIntoStore', () => {
	it('imports tables and values from a ZIP file', async () => {
		const store = createStore();
		const mockFiles = [
			{
				content: 'id,containsUrine,containsStool\nd1,true,false',
				name: 'diaper.csv',
			},
			{
				content:
					'id,valueJson\nselectedProfileId,"""p1"""\n"","""invalid"""\nval2,123\nval3,true\nval4,invalidjson',
				name: '__values.csv',
			},
		];

		const zipBlob = await createZip(mockFiles);
		const file = new File([zipBlob], 'export.zip', {
			type: 'application/zip',
		});

		await importZipIntoStore(store, file);

		expect(store.getTable('diaper')).toEqual({
			d1: { containsStool: false, containsUrine: true },
		});
		expect(store.getValue('selectedProfileId')).toBe('p1');
		expect(store.getValue('val2')).toBe(123);
		expect(store.getValue('val3')).toBe(true);
		expect(store.getValue('val4')).toBeUndefined();
	});

	it('handles unsanitized custom cells and empty IDs gracefully', async () => {
		const store = createStore();
		const mockFiles = [
			{
				content: 'id,customCell,numCell\n,val,10\nr1,hello,42',
				name: 'customTable.csv',
			},
		];

		const zipBlob = await createZip(mockFiles);
		const file = new File([zipBlob], 'test.zip', {
			type: 'application/zip',
		});

		await importZipIntoStore(store, file);

		expect(store.getTable('customTable')).toEqual({
			r1: { customCell: 'hello', numCell: 42 },
		});
	});
});

async function zipFile(files: { content: string; name: string }[]) {
	const zipBlob = await createZip(files);
	return new File([zipBlob], 'backup.zip', { type: 'application/zip' });
}

describe('importZipIntoStore with backups of other app versions', () => {
	it('imports a legacy tooth without replacing a sibling’s record', async () => {
		const sibling = { date: '2024-02-01', profileId: 'sibling', toothId: 71 };
		const store = createStore().setRow('teething', 'tooth:sibling:71', sibling);
		const file = await zipFile([
			{
				content: 'id,date,profileId,toothId\n71,2024-01-01,007,71',
				name: 'teething.csv',
			},
		]);

		await importZipIntoStore(store, file);

		expect(store.getTable('teething')).toEqual({
			'tooth:007:71': { date: '2024-01-01', profileId: '007', toothId: 71 },
			'tooth:sibling:71': sibling,
		});
	});

	it('migrates a backup of an older app version to the new shape', async () => {
		const store = createStore();
		const file = await zipFile([
			{
				content: [
					'id,containsStool,containsUrine,diaperProductId,timestamp',
					'c1,false,true,p1,2026-03-01T10:00:00.000Z',
					'c2,true,false,p1,2026-03-02T10:00:00.000Z',
				].join('\n'),
				name: 'diaperChanges.csv',
			},
			{
				content: 'id,costPerDiaper,isReusable,name\np1,0.35,false,Brand',
				name: 'diaperProducts.csv',
			},
			{
				content: [
					'id,breast,durationInSeconds,endTime,notes,startTime',
					'f1,left,600,,,2026-03-01T09:00:00.000Z',
				].join('\n'),
				name: 'feedingSessions.csv',
			},
			{ content: 'id,name\nkid,Kid', name: 'profiles.csv' },
			{
				content: [
					'id,valueJson',
					'showFeeding,false',
					`feedingInProgress,"${JSON.stringify(
						JSON.stringify({
							breast: 'right',
							startTime: '2026-03-01T12:00:00.000Z',
						}),
					).replaceAll('"', '""')}"`,
				].join('\n'),
				name: '__values.csv',
			},
		]);

		await importZipIntoStore(store, file);

		expect(store.getValues()).toEqual({});
		expect(store.getRow('diaperProducts', 'p1')).toEqual({
			isReusable: false,
			name: 'Brand',
		});
		expect(store.getRow('diaperPurchases', 'estimated-p1')).toEqual({
			diaperCount: 2,
			diaperProductId: 'p1',
			isEstimated: true,
			purchaseDate: '2026-03-01',
			totalPrice: 0.7,
		});
		expect(store.getRow('feedingSessions', 'f1')).toEqual({
			breast: 'left',
			endTime: '2026-03-01T09:10:00.000Z',
			startTime: '2026-03-01T09:00:00.000Z',
			type: 'breast',
		});
		expect(store.getRow('profiles', 'kid')).toEqual({
			name: 'Kid',
			trackDiapers: true,
			trackFeeding: false,
		});
		expect(store.getRow('activeSessions', 'feeding:kid')).toEqual({
			breast: 'right',
			profileId: 'kid',
			sessionId: 'feeding-2026-03-01T12:00:00.000Z',
			startTime: '2026-03-01T12:00:00.000Z',
			type: 'breast',
		});
		// The store keeps its own data version; the import does not set one.
		expect(store.hasTable(VERSION_TABLE_ID)).toBe(false);
	});

	it('round-trips an export of the current version unchanged', async () => {
		const source = createStore()
			.setRow('profiles', 'kid', {
				name: 'Kid',
				trackDiapers: true,
				trackFeeding: true,
			})
			.setRow('teething', 'tooth:kid:71', { profileId: 'kid', toothId: 71 })
			.setRow(VERSION_TABLE_ID, '5', { version: 5 })
			.setValue('currency', 'EUR');
		const [tables, values] = source.getContent();
		const file = await zipFile([
			...Object.entries(tables).map(([tableId, table]) => ({
				content: toCsv(
					Object.entries(table).map(([id, row]) => ({ ...row, id })),
				),
				name: `${tableId}.csv`,
			})),
			{
				content: toCsv(
					Object.entries(values).map(([id, value]) => ({
						id,
						valueJson: JSON.stringify(value),
					})),
				),
				name: '__values.csv',
			},
		]);
		const store = createStore();

		await importZipIntoStore(store, file);

		expect(store.getRow('profiles', 'kid')).toEqual(
			source.getRow('profiles', 'kid'),
		);
		expect(store.getTable('teething')).toEqual(source.getTable('teething'));
		expect(store.getValues()).toEqual({ currency: 'EUR' });
	});

	it('rejects a backup of a newer app version without changing anything', async () => {
		const store = createStore().setRow('profiles', 'kid', { name: 'Kid' });
		const before = store.getContent();
		const file = await zipFile([
			{ content: 'id,name\nkid,Changed', name: 'profiles.csv' },
			{ content: 'id,version\n99,99', name: `${VERSION_TABLE_ID}.csv` },
		]);

		await expect(importZipIntoStore(store, file)).rejects.toBeInstanceOf(
			NewerBackupError,
		);
		expect(store.getContent()).toEqual(before);
	});
});
