import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRangeDates } from './get-range-dates';

describe('getRangeDates', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('includes all of today when the range is "all"', () => {
		const result = getRangeDates('all');
		expect(result.primary.from.getTime()).toBe(0);
		expect(result.primary.to).toEqual(new Date('2024-01-15T23:59:59.999Z'));
		expect(result.secondary).toBeUndefined();
	});

	it.each([
		{
			from: '2024-01-08',
			preset: '7',
			previousFrom: '2024-01-01',
			previousTo: '2024-01-07',
		},
		{
			from: '2024-01-01',
			preset: '14',
			previousFrom: '2023-12-18',
			previousTo: '2023-12-31',
		},
		{
			from: '2023-12-16',
			preset: '30',
			previousFrom: '2023-11-16',
			previousTo: '2023-12-15',
		},
	] as const)(
		'compares the last $preset complete days with the preceding $preset days',
		({ from, preset, previousFrom, previousTo }) => {
			expect(getRangeDates(preset)).toEqual({
				primary: {
					from: new Date(`${from}T00:00:00.000Z`),
					to: new Date('2024-01-14T23:59:59.999Z'),
				},
				secondary: {
					from: new Date(`${previousFrom}T00:00:00.000Z`),
					to: new Date(`${previousTo}T23:59:59.999Z`),
				},
			});
		},
	);

	it('includes today when explicitly selected in a custom range', () => {
		expect(
			getRangeDates('custom', { from: '2024-01-13', to: '2024-01-15' }),
		).toEqual({
			primary: {
				from: new Date('2024-01-13T00:00:00.000Z'),
				to: new Date('2024-01-15T23:59:59.999Z'),
			},
			secondary: {
				from: new Date('2024-01-10T00:00:00.000Z'),
				to: new Date('2024-01-12T23:59:59.999Z'),
			},
		});
	});

	it('does not try to compare an incomplete custom range while it is being edited', () => {
		expect(
			getRangeDates('custom', { from: '', to: '2024-01-15' }).secondary,
		).toBeUndefined();
	});
});
