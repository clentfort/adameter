import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import { useNextBreast } from './use-next-breast';

function renderNextBreast(rows: Record<string, Record<string, string>>) {
	const store = createTestStore();
	for (const [id, row] of Object.entries(rows)) {
		store.setRow(TABLE_IDS.FEEDING_SESSIONS, id, row);
	}

	return renderHook(() => useNextBreast(), {
		wrapper: ({ children }) => (
			<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
		),
	}).result.current;
}

describe('useNextBreast', () => {
	it('starts with the left breast', () => {
		expect(renderNextBreast({})).toBe('left');
	});

	it('alternates from the latest breastfeed', () => {
		expect(
			renderNextBreast({
				f1: {
					breast: 'left',
					endTime: '2024-01-01T10:10:00Z',
					startTime: '2024-01-01T10:00:00Z',
					type: 'breast',
				},
			}),
		).toBe('right');
	});

	it('ignores bottle feeds', () => {
		expect(
			renderNextBreast({
				f1: {
					breast: 'right',
					endTime: '2024-01-01T10:10:00Z',
					startTime: '2024-01-01T10:00:00Z',
					type: 'breast',
				},
				f2: {
					contents: 'breastMilk',
					endTime: '2024-01-01T12:00:00Z',
					startTime: '2024-01-01T12:00:00Z',
					type: 'bottle',
				},
			}),
		).toBe('left');
	});
});
