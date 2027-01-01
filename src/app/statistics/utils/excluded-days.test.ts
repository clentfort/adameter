import { describe, expect, it } from 'vitest';
import { createExcludedDays } from './excluded-days';

const excluded = createExcludedDays([
	{ from: '2024-12-30', to: '2025-01-02' },
	{ from: '2024-12-28', to: '2024-12-30' },
	{ from: '2025-01-04', to: '2025-01-04' },
]);

describe('excluded days', () => {
	it('uses inclusive local calendar days and only counts overlap once', () => {
		expect(
			excluded.countBetween(
				new Date(2024, 11, 29, 22),
				new Date(2025, 0, 4, 1),
			),
		).toBe(6);
		expect(excluded.excludes(new Date(2024, 11, 28, 0))).toBe(true);
		expect(excluded.excludes(new Date(2025, 0, 2, 23, 59))).toBe(true);
		expect(excluded.excludes(new Date(2025, 0, 3, 0))).toBe(false);
	});

	it('detects an excluded day between two otherwise included entries', () => {
		expect(
			excluded.overlaps(new Date(2025, 0, 3, 21), new Date(2025, 0, 5, 5)),
		).toBe(true);
		expect(
			excluded.overlaps(new Date(2025, 0, 3, 21), new Date(2025, 0, 3, 23)),
		).toBe(false);
		expect(excluded.excludes('invalid')).toBe(false);
	});
});
