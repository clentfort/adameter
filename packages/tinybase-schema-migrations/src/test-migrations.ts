import type { Migration, MigrationRegistry } from './types';

/** Renames `pets.kind` to `pets.species`. */
export const renameKind: Migration = {
	createdAt: '2026-01-01',
	migrate: (store) => {
		store.forEachRow('pets', (rowId) => {
			const kind = store.getCell('pets', rowId, 'kind');
			if (kind === undefined) return;
			if (!store.hasCell('pets', rowId, 'species')) {
				store.setCell('pets', rowId, 'species', kind);
			}
			store.delCell('pets', rowId, 'kind');
		});
	},
	name: 'rename kind',
	tables: ['pets'],
	version: 1,
};

/** Moves the `defaultOwner` value into an `owners` row with a fixed id. */
export const moveOwner: Migration = {
	createdAt: '2026-01-02',
	migrate: (store) => {
		const owner = store.getValue('defaultOwner');
		if (typeof owner !== 'string') return;
		if (!store.hasRow('owners', 'default')) {
			store.setRow('owners', 'default', { name: owner });
		}
		store.delValue('defaultOwner');
	},
	name: 'move owner',
	tables: ['owners'],
	values: ['defaultOwner'],
	version: 2,
};

export const testRegistry: MigrationRegistry = {
	migrations: [renameKind, moveOwner],
};
