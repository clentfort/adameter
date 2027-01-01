import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/lib/storage';
import { useCareLayout } from './use-care-layout';

afterEach(() => {
	localStorage.removeItem(STORAGE_KEYS.CARE_LAYOUT);
});

describe('useCareLayout', () => {
	it('defaults to classic and updates all views on this installation', () => {
		const setting = renderHook(useCareLayout);
		const header = renderHook(useCareLayout);
		expect(header.result.current[0]).toBe(false);

		act(() => setting.result.current[1](true));
		expect(header.result.current[0]).toBe(true);
		expect(renderHook(useCareLayout).result.current[0]).toBe(true);

		act(() => setting.result.current[1](false));
		expect(header.result.current[0]).toBe(false);
		expect(localStorage.getItem(STORAGE_KEYS.CARE_LAYOUT)).toBe('false');
	});

	it('reflects a change from another tab without a refresh', () => {
		const { result } = renderHook(useCareLayout);
		act(() => {
			localStorage.setItem(STORAGE_KEYS.CARE_LAYOUT, 'true');
			window.dispatchEvent(
				new StorageEvent('storage', { key: STORAGE_KEYS.CARE_LAYOUT }),
			);
		});
		expect(result.current[0]).toBe(true);
	});
});
