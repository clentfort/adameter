import { describe, expect, it } from 'vitest';
import { migrate } from '../test-utils';
import { feedingTogglePerProfile } from './002-feeding-toggle-per-profile';

describe('002 feeding toggle per profile', () => {
	it('copies a disabled global toggle to every profile and removes it', () => {
		const [tables, values] = migrate(feedingTogglePerProfile, [
			{ profiles: { a: { name: 'A' }, b: { name: 'B' } } },
			{ currency: 'EUR', showFeeding: false },
		]);

		expect(tables.profiles).toEqual({
			a: { name: 'A', trackDiapers: true, trackFeeding: false },
			b: { name: 'B', trackDiapers: true, trackFeeding: false },
		});
		expect(values).toEqual({ currency: 'EUR' });
	});

	it('tracks feeding unless it was turned off', () => {
		for (const showFeeding of [true, undefined, 'false', 0]) {
			const [tables, values] = migrate(feedingTogglePerProfile, [
				{ profiles: { a: { name: 'A' } } },
				showFeeding === undefined ? {} : { showFeeding },
			]);
			expect(tables.profiles.a).toEqual({
				name: 'A',
				trackDiapers: true,
				trackFeeding: true,
			});
			expect(values).toEqual({});
		}
	});

	it('keeps switches a profile already has', () => {
		const [tables] = migrate(feedingTogglePerProfile, [
			{
				profiles: {
					a: { name: 'A', trackDiapers: false, trackFeeding: true },
					b: { name: 'B', trackFeeding: false },
				},
			},
			{ showFeeding: true },
		]);

		expect(tables.profiles).toEqual({
			a: { name: 'A', trackDiapers: false, trackFeeding: true },
			b: { name: 'B', trackDiapers: true, trackFeeding: false },
		});
	});

	it('replaces switches that are not booleans', () => {
		const [tables] = migrate(feedingTogglePerProfile, [
			{ profiles: { a: { name: 'A', trackDiapers: 'no', trackFeeding: 1 } } },
			{ showFeeding: false },
		]);

		expect(tables.profiles.a).toEqual({
			name: 'A',
			trackDiapers: true,
			trackFeeding: false,
		});
	});

	it('removes the global toggle when there are no profiles', () => {
		expect(
			migrate(feedingTogglePerProfile, [{}, { showFeeding: false }]),
		).toEqual([{}, {}]);
	});

	it('changes nothing in data in the new shape', () => {
		const content = {
			profiles: { a: { name: 'A', trackDiapers: false, trackFeeding: true } },
		};
		expect(migrate(feedingTogglePerProfile, [content, {}])).toEqual([
			content,
			{},
		]);
	});
});
