import { describe, expect, it } from 'vitest';
import { migrate } from '../test-utils';
import { profileScopedTeeth } from './005-profile-scoped-teeth';

const eruption = {
	date: '2024-01-01',
	deviceId: 'old-device',
	notes: 'First tooth',
};

describe('profileScopedTeeth', () => {
	it('moves old rows and cleared rows without touching a sibling’s tooth', () => {
		const sibling = { date: '2024-02-01', profileId: 'sibling', toothId: 71 };
		const [tables] = migrate(profileScopedTeeth, [
			{
				teething: {
					'51': { profileId: 'child', toothId: 51 },
					'71': { ...eruption, profileId: 'child', toothId: '71' },
					'tooth:sibling:71': sibling,
				},
			},
			{},
		]);

		expect(tables.teething).toEqual({
			'tooth:child:51': { profileId: 'child', toothId: 51 },
			'tooth:child:71': { ...eruption, profileId: 'child', toothId: 71 },
			'tooth:sibling:71': sibling,
		});
	});

	it('does not reintroduce a date when a scoped version already exists', () => {
		const cleared = { profileId: 'child', toothId: 71 };
		const [tables] = migrate(profileScopedTeeth, [
			{
				teething: {
					'71': { ...eruption, ...cleared },
					'tooth:child:71': cleared,
				},
			},
			{},
		]);

		expect(tables.teething).toEqual({ 'tooth:child:71': cleared });
	});

	it('leaves rows it cannot safely identify unchanged', () => {
		const teething = {
			'71': { ...eruption, toothId: 71 },
			'unknown': { ...eruption, profileId: 'child' },
		};
		expect(migrate(profileScopedTeeth, [{ teething }, {}])).toEqual([
			{ teething },
			{},
		]);
	});
});
