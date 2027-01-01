import { describe, expect, it } from 'vitest';
import { isSavedByPotty } from './potty';

describe('isSavedByPotty', () => {
	it('returns true when potty urine hit but no diaper urine', () => {
		expect(
			isSavedByPotty({
				containsStool: false,
				containsUrine: false,
				pottyStool: false,
				pottyUrine: true,
			}),
		).toBe(true);
	});

	it('returns true when potty stool hit but no diaper stool', () => {
		expect(
			isSavedByPotty({
				containsStool: false,
				containsUrine: true,
				pottyStool: true,
				pottyUrine: false,
			}),
		).toBe(true);
	});

	it('returns false when potty urine hit but diaper also contains urine', () => {
		expect(
			isSavedByPotty({
				containsStool: false,
				containsUrine: true,
				pottyStool: false,
				pottyUrine: true,
			}),
		).toBe(false);
	});

	it('returns false when no potty hits occurred', () => {
		expect(
			isSavedByPotty({
				containsStool: true,
				containsUrine: true,
				pottyStool: false,
				pottyUrine: false,
			}),
		).toBe(false);
	});
});
