import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import { getStartPath, useProfileFeatures } from './use-profile-features';

describe('useProfileFeatures', () => {
	it('enables everything while no child exists', () => {
		const { result } = renderHook(() => useProfileFeatures(), {
			wrapper: TinyBaseTestWrapper,
		});

		expect(result.current).toEqual({ diapers: true, feeding: true });
	});

	it('reads the toggles of the selected child', () => {
		const store = createTestStore();
		store.setRow(TABLE_IDS.PROFILES, 'ada', {
			name: 'Ada',
			trackDiapers: true,
			trackFeeding: false,
		});

		const { result } = renderHook(() => useProfileFeatures(), {
			wrapper: ({ children }) => (
				<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
			),
		});

		expect(result.current).toEqual({ diapers: true, feeding: false });
	});

	it('treats a child synced from an older app version as tracking everything', () => {
		const store = createTestStore();
		store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });

		const { result } = renderHook(() => useProfileFeatures(), {
			wrapper: ({ children }) => (
				<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
			),
		});

		expect(result.current).toEqual({ diapers: true, feeding: true });
	});
});

describe('getStartPath', () => {
	it.each([
		[{ diapers: true, feeding: true }, '/feeding'],
		[{ diapers: true, feeding: false }, '/diaper'],
		[{ diapers: false, feeding: false }, '/growth'],
	])('starts %o on %s', (features, path) => {
		expect(getStartPath(features)).toBe(path);
	});
});
