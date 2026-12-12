import { createMergeableStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import {
	getDataVersion,
	getLatestVersion,
	isMigrationDeletable,
	setDataVersion,
	validateRegistry,
} from './registry';
import { moveOwner, renameKind } from './test-migrations';

describe('validateRegistry', () => {
	it('accepts ascending versions above the baseline', () => {
		expect(() =>
			validateRegistry({ migrations: [renameKind, moveOwner] }),
		).not.toThrow();
		expect(() =>
			validateRegistry({ baselineVersion: 1, migrations: [moveOwner] }),
		).not.toThrow();
	});

	it('rejects duplicate, unordered or deleted versions', () => {
		expect(() =>
			validateRegistry({ migrations: [moveOwner, renameKind] }),
		).toThrow();
		expect(() =>
			validateRegistry({ migrations: [renameKind, renameKind] }),
		).toThrow();
		expect(() =>
			validateRegistry({ baselineVersion: 2, migrations: [moveOwner] }),
		).toThrow();
	});

	it('requires a fixed migration above a revoked one', () => {
		expect(() =>
			validateRegistry({ migrations: [renameKind], revokedVersions: [2] }),
		).toThrow();
		expect(() =>
			validateRegistry({
				migrations: [renameKind, moveOwner],
				revokedVersions: [2],
			}),
		).toThrow();
		expect(() =>
			validateRegistry({
				migrations: [renameKind, { ...moveOwner, version: 3 }],
				revokedVersions: [2],
			}),
		).not.toThrow();
	});
});

describe('getLatestVersion', () => {
	it('keeps the baseline when every migration was deleted', () => {
		expect(getLatestVersion({ baselineVersion: 4, migrations: [] })).toBe(4);
		expect(getLatestVersion({ migrations: [renameKind, moveOwner] })).toBe(2);
	});
});

describe('isMigrationDeletable', () => {
	it('allows deleting migrations older than a month', () => {
		expect(isMigrationDeletable(renameKind, new Date('2026-01-20'))).toBe(
			false,
		);
		expect(isMigrationDeletable(renameKind, new Date('2026-02-02'))).toBe(true);
	});
});

describe('data version', () => {
	it('keeps the highest version when devices merge', () => {
		const deviceA = createMergeableStore('a');
		const deviceB = createMergeableStore('b');
		setDataVersion(deviceA, 4);
		// Device B writes a lower version later; a single value would let it win.
		setDataVersion(deviceB, 2);

		deviceA.merge(deviceB);

		expect(getDataVersion(deviceA)).toBe(4);
		expect(getDataVersion(deviceB)).toBe(4);
	});

	it('never lowers the version', () => {
		const store = createMergeableStore();
		setDataVersion(store, 3);
		setDataVersion(store, 1);
		expect(getDataVersion(store)).toBe(3);
	});
});
