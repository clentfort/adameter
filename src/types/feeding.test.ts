import { describe, expect, it } from 'vitest';
import { parseFeedingFormValues } from './feeding';

describe('feeding schema transforms', () => {
	it('parses feeding form values into persisted data including location coordinates', () => {
		expect(
			parseFeedingFormValues({
				amount: '',
				breast: 'right',
				contents: 'unspecified',
				date: '2026-03-07',
				duration: '10',
				locationLatitude: '37.7749',
				locationLongitude: '-122.4194',
				time: '08:15',
				type: 'breast',
			}),
		).toEqual({
			amount: '',
			breast: 'right',
			contents: 'unspecified',
			endTime: '2026-03-07T08:25:00.000Z',
			locationLatitude: 37.7749,
			locationLongitude: -122.4194,
			startTime: '2026-03-07T08:15:00.000Z',
			type: 'breast',
		});
	});
});
