import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDiaperChanges } from '@/test-utils/factories/diaper-change';
import { allChanges, products } from '@/test-utils/reusable-savings';
import ReusableSavingsCard from './reusable-savings-card';

vi.mock('@/hooks/use-currency', () => ({
	useCurrency: () => ['EUR', vi.fn()] as const,
}));

describe('ReusableSavingsCard', () => {
	it('shows negative savings and the cost breakdown', () => {
		render(
			<ReusableSavingsCard allDiaperChanges={allChanges} products={products} />,
		);

		expect(screen.getByText('Reusable Diaper Metrics')).toBeInTheDocument();
		for (const [label, amount] of [
			['Total Savings', '-€0.20'],
			['Total Cost', '€1.40'],
			['Upfront Cost', '€0.60'],
			['Usage Cost', '€0.80'],
			['Hypothetical Disposable Cost', '€2.00'],
		] as const) {
			expect(screen.getByText(label).nextElementSibling?.textContent).toBe(
				amount,
			);
		}

		expect(screen.queryByText('Not yet reached')).not.toBeInTheDocument();
	});

	it('does not render when no reusable product is configured', () => {
		render(
			<ReusableSavingsCard
				allDiaperChanges={allChanges}
				products={products.filter((product) => !product.isReusable)}
			/>,
		);

		expect(
			screen.queryByText('Reusable Diaper Metrics'),
		).not.toBeInTheDocument();
	});

	it('renders estimated break-even date when estimatedBreakEvenDate is calculated', () => {
		const estChanges: DiaperChange[] = createDiaperChanges([
			{
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'product-disposable-1',
				timestamp: '2026-02-01T10:00:00.000Z',
			},
			{
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'product-reusable-1',
				timestamp: '2026-02-02T10:00:00.000Z',
			},
		]);

		const estProducts: DiaperProduct[] = [
			{
				costPerDiaper: 0.3,
				id: 'product-disposable-1',
				isReusable: false,
				name: 'Disposable Hero',
			},
			{
				costPerDiaper: 0.1,
				id: 'product-reusable-1',
				isReusable: true,
				name: 'Reusable Hero',
				upfrontCost: 10.0,
			},
		];

		render(
			<ReusableSavingsCard
				allDiaperChanges={estChanges}
				products={estProducts}
			/>,
		);

		expect(screen.getByText(/Est\./)).toBeInTheDocument();
	});

	it('renders not yet reached when break-even date is null', () => {
		const cheapChanges: DiaperChange[] = createDiaperChanges([
			{
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'product-disposable-cheap',
				timestamp: '2026-02-01T10:00:00.000Z',
			},
			{
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'product-reusable-expensive',
				timestamp: '2026-02-02T10:00:00.000Z',
			},
		]);

		const cheapProducts: DiaperProduct[] = [
			{
				costPerDiaper: 0.2,
				id: 'product-disposable-cheap',
				isReusable: false,
				name: 'Cheap Disposable',
			},
			{
				costPerDiaper: 0.5,
				id: 'product-reusable-expensive',
				isReusable: true,
				name: 'Expensive Reusable',
				upfrontCost: 10.0,
			},
		];

		render(
			<ReusableSavingsCard
				allDiaperChanges={cheapChanges}
				products={cheapProducts}
			/>,
		);

		expect(screen.getByText('Not yet reached')).toBeInTheDocument();
	});
});
