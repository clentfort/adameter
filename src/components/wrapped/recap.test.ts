import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { getRecap } from './recap';

const diaper = { containsStool: false, containsUrine: true, profileId: 'a' };

describe('Wrapped 2026', () => {
	it('compares local calendar years, starting sessions only once and skipping invalid entries', () => {
		const store = createStore().setTables({
			diaperChanges: {
				bad: { ...diaper, timestamp: '2026-02-31' },
				before: { ...diaper, timestamp: '2024-12-31T23:59:59' },
				future: { ...diaper, timestamp: '2027-01-01T00:00:00' },
				incomplete: { timestamp: '2026-01-01' },
				last: { ...diaper, timestamp: '2026-12-31T23:59:59' },
				offset: { ...diaper, timestamp: '2026-01-01T00:30:00+01:00' },
				previous: { ...diaper, timestamp: '2025-01-01T00:00:00' },
			},
			feedingSessions: {
				f: {
					breast: 'left',
					endTime: '2026-01-01T00:10:00',
					profileId: 'a',
					startTime: '2025-12-31T23:50:00',
					type: 'breast',
				},
			},
			profiles: { a: { name: 'Ada' } },
		});
		expect(getRecap(store)?.family).toMatchObject({
			current: { diapers: 1, night: 0, total: 1 },
			previous: { diapers: 2, feeds: 1, night: 1, total: 3 },
		});
	});
	it('keeps household pumping out of both child spotlights and ignores removed profiles and estimated purchases', () => {
		const session = {
			endTime: '2026-04-04T06:09',
			startTime: '2026-04-04T05:59',
		};
		const purchase = {
			diaperCount: 20,
			diaperProductId: 'd',
			profileId: 'a',
			purchaseDate: '2026-04-05',
			totalPrice: 3,
		};
		const store = createStore()
			.setTables({
				diaperChanges: {
					one: { ...diaper, timestamp: '2026-04-04T06:00' },
					removed: {
						...diaper,
						profileId: 'old',
						timestamp: '2026-04-04T06:00',
					},
				},
				diaperPurchases: {
					estimate: { ...purchase, isEstimated: true },
					one: purchase,
				},
				events: {
					one: {
						profileId: 'a',
						startDate: '2026-04-05T07:00',
						title: 'Smile',
						type: 'point',
					},
				},
				feedingSessions: {
					one: {
						...session,
						contents: 'formula',
						profileId: 'b',
						type: 'bottle',
					},
				},
				growthMeasurements: {
					one: { date: '2026-04-05', height: 80, profileId: 'a' },
				},
				profiles: {
					a: { dob: '2024-02-29', name: 'Ada' },
					b: { dob: '2026-02-03', name: 'Lou' },
					c: { dob: '2027-02-03' },
				},
				pumpingSessions: { one: { ...session, side: 'left' } },
				teething: {
					missing: { profileId: 'b', toothId: 52 },
					one: { date: '2026-04-04', profileId: 'b', toothId: 51 },
				},
			})
			.setValue('selectedProfileId', 'b');
		expect(getRecap(store)).toMatchObject({
			children: [
				{
					birthday: { age: 2, date: new Date(2024, 1, 29) },
					current: { pumping: 0, total: 4 },
					name: 'Ada',
				},
				{
					birthday: { age: 0 },
					current: { pumping: 0, total: 2 },
					name: 'Lou',
				},
			],
			family: {
				current: {
					diapers: 1,
					events: 1,
					feeds: 1,
					growth: 1,
					night: 2,
					pumping: 1,
					purchases: 1,
					teeth: 1,
					total: 7,
				},
			},
			peak: { count: 4, date: new Date(2026, 3, 4) },
		});
	});
	it('does not make up a story for an empty year or a malformed date of birth', () => {
		const store = createStore().setTables({
			diaperChanges: { one: { ...diaper, timestamp: '2025-04-04' } },
			profiles: { a: { dob: 'nope' } },
		});
		expect(getRecap(store)).toBeNull();
		store.setRow('profiles', 'a', { birthday: '2026-04-04' });
		expect(getRecap(store)?.children[0].birthday?.age).toBe(0);
	});
});
