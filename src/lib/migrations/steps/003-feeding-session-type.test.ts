import { describe, expect, it } from 'vitest';
import { migrate } from '../test-utils';
import { feedingSessionType } from './003-feeding-session-type';

function migrateSession(session: Record<string, number | string>) {
	const [tables] = migrate(feedingSessionType, [
		{ feedingSessions: { s1: session } },
		{},
	]);
	return tables.feedingSessions.s1;
}

describe('003 feeding session type', () => {
	it('turns an untyped session into a breastfeed ending after its duration', () => {
		expect(
			migrateSession({
				breast: 'left',
				durationInSeconds: 600,
				startTime: '2026-03-01T10:00:00.000Z',
			}),
		).toEqual({
			breast: 'left',
			endTime: '2026-03-01T10:10:00.000Z',
			startTime: '2026-03-01T10:00:00.000Z',
			type: 'breast',
		});
	});

	it('prefers the duration over an end time stored next to it', () => {
		expect(
			migrateSession({
				breast: 'left',
				durationInSeconds: 600,
				endTime: '2026-03-01T10:20:00.000Z',
				startTime: '2026-03-01T10:00:00.000Z',
			}).endTime,
		).toBe('2026-03-01T10:10:00.000Z');
	});

	it('reads durations that imports stored as text', () => {
		expect(
			migrateSession({
				breast: 'left',
				durationInSeconds: '90',
				startTime: '2026-03-01T13:00:00.000Z',
			}).endTime,
		).toBe('2026-03-01T13:01:30.000Z');
	});

	it('keeps the end time of a session without a duration', () => {
		expect(
			migrateSession({
				breast: 'right',
				endTime: '2026-03-01T11:15:00.000Z',
				startTime: '2026-03-01T11:00:00.000Z',
			}),
		).toEqual({
			breast: 'right',
			endTime: '2026-03-01T11:15:00.000Z',
			startTime: '2026-03-01T11:00:00.000Z',
			type: 'breast',
		});
	});

	it('ends a session without a usable duration when it started', () => {
		for (const durationInSeconds of [undefined, 'long', '']) {
			expect(
				migrateSession({
					breast: 'right',
					startTime: '2026-03-01T12:00:00.000Z',
					...(durationInSeconds === undefined ? {} : { durationInSeconds }),
				}),
			).toEqual({
				breast: 'right',
				endTime: '2026-03-01T12:00:00.000Z',
				startTime: '2026-03-01T12:00:00.000Z',
				type: 'breast',
			});
		}
	});

	it('ends a session with an unreadable start time when it started', () => {
		expect(
			migrateSession({
				breast: 'left',
				durationInSeconds: 60,
				startTime: 'not a date',
			}),
		).toEqual({
			breast: 'left',
			endTime: 'not a date',
			startTime: 'not a date',
			type: 'breast',
		});
	});

	it('sets only the type when there is no start time', () => {
		expect(migrateSession({ breast: 'left', durationInSeconds: 60 })).toEqual({
			breast: 'left',
			type: 'breast',
		});
	});

	it('only drops the old duration of a typed session', () => {
		expect(
			migrateSession({
				amount: 120,
				contents: 'formula',
				durationInSeconds: 30,
				endTime: '2026-03-01T14:00:00.000Z',
				startTime: '2026-03-01T14:00:00.000Z',
				type: 'bottle',
			}),
		).toEqual({
			amount: 120,
			contents: 'formula',
			endTime: '2026-03-01T14:00:00.000Z',
			startTime: '2026-03-01T14:00:00.000Z',
			type: 'bottle',
		});
	});

	it('changes nothing in data in the new shape', () => {
		const content = {
			feedingSessions: {
				s1: {
					breast: 'left',
					endTime: '2026-03-01T10:10:00.000Z',
					startTime: '2026-03-01T10:00:00.000Z',
					type: 'breast',
				},
			},
		};
		expect(migrate(feedingSessionType, [content, {}])).toEqual([content, {}]);
	});
});
