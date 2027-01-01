import { describe, expect, it } from 'vitest';
import { parseEventFormValues } from './event';

describe('event schema transforms', () => {
	it('parses event form values into persisted data including location coordinates', () => {
		expect(
			parseEventFormValues({
				color: '#123456',
				endDate: '2026-03-07',
				endTime: '08:30',
				excludeFromRecords: true,
				hasEndDate: true,
				locationLatitude: '37.7749',
				locationLongitude: '-122.4194',
				notes: '  milestone  ',
				startDate: '2026-03-07',
				startTime: '08:00',
				title: '  Checkup  ',
				type: 'period',
			}),
		).toEqual({
			color: '#123456',
			endDate: '2026-03-07T08:30:00.000Z',
			excludeFromRecords: true,
			locationLatitude: 37.7749,
			locationLongitude: -122.4194,
			notes: 'milestone',
			startDate: '2026-03-07T08:00:00.000Z',
			title: 'Checkup',
			type: 'period',
		});
	});
	it('preserves the calendar day when normalizing a late-night same-day period', () => {
		const event = parseEventFormValues({
			color: '#123456',
			endDate: '2026-03-07',
			endTime: '23:15',
			excludeFromRecords: true,
			hasEndDate: true,
			notes: '',
			startDate: '2026-03-07',
			startTime: '23:15',
			title: 'Care break',
			type: 'period',
		});
		expect(event.endDate).toBe('2026-03-07T23:59:59.999Z');
	});
});
