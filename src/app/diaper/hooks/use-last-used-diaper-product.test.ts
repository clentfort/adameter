import type { DiaperChange } from '@/types/diaper';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLatestDiaperChangeRecord } from '@/hooks/use-diaper-changes';
import { useHiddenDiaperProductIds } from '@/hooks/use-diaper-product-visibility';
import { useLastUsedDiaperProduct } from './use-last-used-diaper-product';

vi.mock('@/hooks/use-diaper-changes', () => ({
	useLatestDiaperChangeRecord: vi.fn(),
}));

vi.mock('@/hooks/use-diaper-product-visibility', () => ({
	useHiddenDiaperProductIds: vi.fn(() => new Set()),
}));

describe('useLastUsedDiaperProduct', () => {
	it('returns undefined when there is no latest diaper change', () => {
		vi.mocked(useLatestDiaperChangeRecord).mockReturnValue(undefined);

		const { result } = renderHook(() => useLastUsedDiaperProduct());

		expect(result.current).toBeUndefined();
	});

	it('returns diaperProductId from the latest diaper change', () => {
		vi.mocked(useLatestDiaperChangeRecord).mockReturnValue({
			diaperProductId: 'test-product-id',
			id: 'test-id',
			timestamp: '2024-01-01T10:00:00Z',
		} as unknown as DiaperChange);

		const { result } = renderHook(() => useLastUsedDiaperProduct());

		expect(result.current).toBe('test-product-id');
	});

	it('returns undefined if the latest diaper change has no diaperProductId', () => {
		vi.mocked(useLatestDiaperChangeRecord).mockReturnValue({
			id: 'test-id',
			timestamp: '2024-01-01T10:00:00Z',
		} as unknown as DiaperChange);

		const { result } = renderHook(() => useLastUsedDiaperProduct());

		expect(result.current).toBeUndefined();
	});

	it('does not preselect a product hidden for the child', () => {
		vi.mocked(useLatestDiaperChangeRecord).mockReturnValue({
			diaperProductId: 'hidden',
			id: 'test-id',
			timestamp: '2024-01-01T10:00:00Z',
		} as unknown as DiaperChange);
		vi.mocked(useHiddenDiaperProductIds).mockReturnValue(new Set(['hidden']));

		const { result } = renderHook(() => useLastUsedDiaperProduct());

		expect(result.current).toBeUndefined();
	});
});
