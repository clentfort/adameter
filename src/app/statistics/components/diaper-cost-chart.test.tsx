import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createExcludedDays } from '../utils/excluded-days';
import DiaperCostChart from './diaper-cost-chart';

vi.mock('@/components/charts/bar-chart', () => ({
	default: ({
		datasets,
		labels,
	}: {
		datasets: Array<{ data: (number | null)[]; label: string }>;
		labels: string[];
	}) => (
		<div data-labels={JSON.stringify(labels)} data-testid="bar-chart">
			{datasets.map((dataset, idx) => (
				<span
					data-testid="dataset-label"
					data-values={JSON.stringify(dataset.data)}
					key={idx}
				>
					{dataset.label}
				</span>
			))}
		</div>
	),
}));

vi.mock('@/hooks/use-currency', () => ({
	useCurrency: () => ['EUR', vi.fn()],
}));

vi.mock('@/hooks/use-show-comparison-charts', () => ({
	useShowComparisonCharts: () => [true, vi.fn()],
}));

describe('DiaperCostChart', () => {
	it('preserves dataset order based on first appearance in diaperChanges', () => {
		const productA: DiaperProduct = {
			costPerDiaper: 0.5,
			id: 'prod-a',
			isReusable: false,
			name: 'Product A',
		};

		const productB: DiaperProduct = {
			costPerDiaper: 0.8,
			id: 'prod-b',
			isReusable: false,
			name: 'Product B',
		};

		const diaperChanges: DiaperChange[] = [
			{
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'prod-b',
				id: 'change-1',
				timestamp: new Date('2025-01-02T10:00:00Z').toISOString(),
			},
			{
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'prod-a',
				id: 'change-2',
				timestamp: new Date('2025-01-01T10:00:00Z').toISOString(),
			},
		];

		const primaryRange = {
			from: new Date('2025-01-01T00:00:00Z'),
			to: new Date('2025-01-02T23:59:59Z'),
		};

		render(
			<DiaperCostChart
				diaperChanges={diaperChanges}
				primaryRange={primaryRange}
				products={[productA, productB]}
			/>,
		);

		const labels = screen
			.getAllByTestId('dataset-label')
			.map((el) => el.textContent);

		expect(labels).toEqual(['Product B', 'Product A']);
	});
	it('shows excluded dates as gaps and keeps unmarked dates aligned', () => {
		render(
			<DiaperCostChart
				diaperChanges={[
					{
						containsStool: false,
						containsUrine: true,
						diaperProductId: 'p',
						id: 'change',
						timestamp: '2025-01-03T10:00:00Z',
					},
				]}
				excludedDays={createExcludedDays([
					{ from: '2024-12-29', to: '2024-12-29' },
					{ from: '2025-01-02', to: '2025-01-02' },
				])}
				primaryRange={{ from: new Date(2025, 0, 1), to: new Date(2025, 0, 3) }}
				products={[
					{ costPerDiaper: 0.5, id: 'p', isReusable: false, name: 'Diaper' },
				]}
				secondaryRange={{
					from: new Date(2024, 11, 29),
					to: new Date(2024, 11, 31),
				}}
			/>,
		);
		expect(screen.getByTestId('bar-chart')).toHaveAttribute(
			'data-labels',
			'["Jan 1†","Jan 2*","Jan 3"]',
		);
		expect(screen.getByTestId('bar-chart')).toHaveTextContent(
			'Daily Cost (Prev)',
		);
		expect(screen.getByText('Daily Cost (Prev)')).toHaveAttribute(
			'data-values',
			'[null,0,0]',
		);
		expect(
			screen.getByText(
				'† The matching day in the comparison period was excluded.',
			),
		).toBeVisible();
		expect(screen.getByText('Diaper')).toHaveAttribute(
			'data-values',
			'[0,null,0.5]',
		);
		expect(
			screen.getByText('* Day excluded in the selected period.'),
		).toBeVisible();
	});
});
