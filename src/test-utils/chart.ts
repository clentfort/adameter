import { act } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

export const mockDestroy = vi.fn();
export const mockChart = vi.fn<(...args: unknown[]) => void>();

vi.mock('chart.js/auto', () => ({
	default: class Chart {
		destroy = mockDestroy;
		constructor(...args: unknown[]) {
			mockChart(...args);
		}
	},
}));

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
		{} as CanvasRenderingContext2D,
	);
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

export function runIdleCallback() {
	act(() => {
		vi.runOnlyPendingTimers();
	});
}
