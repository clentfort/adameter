import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LogPurchaseDialog } from './log-purchase-dialog';

vi.mock('@/hooks/use-diaper-products', () => ({
	useDiaperProductsSnapshot: () => [
		{ id: 'cloth', isReusable: true, name: 'Cloth' },
	],
	useFrecencySortedDiaperProductIds: () => ['cloth'],
}));

vi.mock('@/hooks/use-diaper-product-visibility', () => ({
	useHiddenDiaperProductIds: () => new Set(),
}));

describe('LogPurchaseDialog', () => {
	it('links to the product settings when there are no disposable products', () => {
		render(
			<LogPurchaseDialog
				initialProductId="cloth"
				onClose={vi.fn()}
				onSave={vi.fn()}
			/>,
		);

		expect(
			screen.getByText(/no disposable diaper products to choose from/i),
		).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: /missing a product/i }),
		).toHaveAttribute('href', '/settings/diapers');
		expect(
			screen.queryByLabelText(/number of diapers/i),
		).not.toBeInTheDocument();
	});
});
