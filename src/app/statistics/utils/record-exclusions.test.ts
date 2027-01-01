import type { Event } from '@/types/event';
import { describe, expect, it } from 'vitest';
import { getRecordExclusions } from './record-exclusions';

const point: Event = {
	excludeFromRecords: true,
	id: 'point',
	startDate: '2025-01-10T12:00:00Z',
	title: 'One day',
	type: 'point',
};

const period: Event = {
	endDate: '2025-01-15T08:00:00Z',
	excludeFromRecords: true,
	id: 'period',
	startDate: '2025-01-12T22:00:00Z',
	title: 'Several days',
	type: 'period',
};

const today = '2025-01-20';

describe('getRecordExclusions', () => {
	it('excludes whole local days, including the first and last day of a period', () => {
		const excluded = getRecordExclusions([point, period], today);
		expect(excluded.overlaps('2025-01-10T00:00:00Z')).toBe(true);
		expect(excluded.overlaps('2025-01-11T14:00:00Z')).toBe(false);
		expect(excluded.overlaps('2025-01-12T07:00:00Z')).toBe(true);
		expect(excluded.overlaps('2025-01-15T23:59:00Z')).toBe(true);
		expect(excluded.overlaps('2025-01-16T00:00:00Z')).toBe(false);
	});

	it('recognizes incomplete gaps and skips unmarked and invalid events', () => {
		const excluded = getRecordExclusions(
			[
				period,
				{ ...point, excludeFromRecords: false },
				{ ...period, endDate: 'invalid' },
			],
			today,
		);
		expect(excluded.overlaps('2025-01-11', '2025-01-16')).toBe(true);
		expect(excluded.overlaps('2025-01-09', '2025-01-11')).toBe(false);
		expect(excluded.overlaps('invalid')).toBe(false);
	});

	it('treats a marked ongoing event as excluded through today', () => {
		const excluded = getRecordExclusions(
			[{ ...period, endDate: undefined }],
			today,
		);
		expect(excluded.overlaps(today)).toBe(true);
		expect(excluded.overlaps('2025-01-21')).toBe(false);
	});
});
