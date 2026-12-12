import type { Values } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { migrate } from '../test-utils';
import { runningFeedingToActiveSession } from './004-running-feeding-to-active-session';

const ONE_PROFILE = { a: { name: 'A' } };
const TWO_PROFILES = { a: { name: 'A' }, b: { name: 'B' } };

function feeding(value: object): Values {
	return { feedingInProgress: JSON.stringify(value) };
}

function migrateFeeding(
	profiles: Record<string, Record<string, string>>,
	values: Values,
	activeSessions: Record<string, Record<string, string>> = {},
) {
	const [tables, migratedValues] = migrate(runningFeedingToActiveSession, [
		{ activeSessions, profiles },
		values,
	]);
	return {
		activeSessions: tables.activeSessions ?? {},
		values: migratedValues,
	};
}

describe('004 running feeding to active session', () => {
	it('moves the running feed to the active sessions of its profile', () => {
		expect(
			migrateFeeding(
				TWO_PROFILES,
				feeding({
					breast: 'left',
					id: 's1',
					profileId: 'b',
					startTime: '2026-03-01T10:00:00.000Z',
				}),
			),
		).toEqual({
			activeSessions: {
				'feeding:b': {
					breast: 'left',
					profileId: 'b',
					sessionId: 's1',
					startTime: '2026-03-01T10:00:00.000Z',
					type: 'breast',
				},
			},
			values: {},
		});
	});

	it('uses the only profile and derives a stable session id', () => {
		expect(
			migrateFeeding(
				ONE_PROFILE,
				feeding({ breast: 'right', startTime: '2026-03-01T10:00:00.000Z' }),
			).activeSessions,
		).toEqual({
			'feeding:a': {
				breast: 'right',
				profileId: 'a',
				sessionId: 'feeding-2026-03-01T10:00:00.000Z',
				startTime: '2026-03-01T10:00:00.000Z',
				type: 'breast',
			},
		});
	});

	it('keeps a feed whose profile has not synced yet', () => {
		expect(
			migrateFeeding(
				ONE_PROFILE,
				feeding({
					breast: 'left',
					profileId: 'later',
					startTime: '2026-03-01T10:00:00.000Z',
				}),
			).activeSessions,
		).toHaveProperty('feeding:later');
	});

	it('drops a feed without profile when there are several or none', () => {
		const value = feeding({
			breast: 'left',
			startTime: '2026-03-01T10:00:00.000Z',
		});
		for (const profiles of [TWO_PROFILES, {}]) {
			expect(migrateFeeding(profiles, value)).toEqual({
				activeSessions: {},
				values: {},
			});
		}
	});

	it('drops feeds it cannot read', () => {
		for (const values of [
			{ feedingInProgress: '{not json' },
			{ feedingInProgress: 'null' },
			{ feedingInProgress: 42 },
			feeding({ breast: 'middle', startTime: '2026-03-01T10:00:00.000Z' }),
			feeding({ breast: 'left', startTime: '' }),
			feeding({ breast: 'left' }),
		]) {
			expect(migrateFeeding(ONE_PROFILE, values)).toEqual({
				activeSessions: {},
				values: {},
			});
		}
	});

	it('does not overwrite a timer that already runs', () => {
		const running = {
			breast: 'right',
			sessionId: 'new',
			startTime: '2026-03-01T11:00:00.000Z',
			type: 'breast',
		};
		expect(
			migrateFeeding(
				ONE_PROFILE,
				feeding({ breast: 'left', startTime: '2026-03-01T10:00:00.000Z' }),
				{ 'feeding:a': running },
			),
		).toEqual({ activeSessions: { 'feeding:a': running }, values: {} });
	});

	it('changes nothing in data in the new shape', () => {
		const content = {
			activeSessions: {
				'feeding:a': {
					breast: 'left',
					profileId: 'a',
					sessionId: 's1',
					startTime: '2026-03-01T10:00:00.000Z',
					type: 'breast',
				},
			},
			profiles: ONE_PROFILE,
		};
		expect(migrate(runningFeedingToActiveSession, [content, {}])).toEqual([
			content,
			{},
		]);
	});
});
