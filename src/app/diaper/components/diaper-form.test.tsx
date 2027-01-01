import type { DiaperChange } from '@/types/diaper';
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nContext } from '@/contexts/i18n-context';
import { STORE_VALUE_LOCATION_TRACKING } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import DiaperForm from './diaper-form';

const mockUpsertPurchase = vi.fn();

vi.mock('@/hooks/use-diaper-purchases', () => ({
	useUpsertDiaperPurchase: () => mockUpsertPurchase,
}));

vi.mock('@/hooks/use-diaper-changes', () => ({
	useDiaperChangesSnapshot: () => [],
}));

vi.mock('@/hooks/use-diaper-products', () => ({
	useDiaperProduct: (productId: string | undefined) => {
		if (productId === 'archived-id') {
			return {
				archived: true,
				id: 'archived-id',
				isReusable: false,
				name: 'Archived Product',
			};
		}
		if (productId === 'non-existent') {
			return undefined;
		}
		return productId
			? { id: productId, isReusable: false, name: `Product ${productId}` }
			: undefined;
	},
	useDiaperProductsSnapshot: () => [
		{ id: '1', isReusable: false, name: 'Product 1' },
		{ id: '2', isReusable: true, name: 'Product 2' },
		{ archived: true, id: 'archived-id', isReusable: false, name: 'Archived' },
	],
	useFrecencySortedDiaperProductIds: () => [
		'1',
		'2',
		'archived-id',
		'non-existent',
	],
}));

describe('DiaperForm', () => {
	const mockOnSave = vi.fn();
	const mockOnClose = vi.fn();

	const baseProps = {
		onClose: mockOnClose,
		onSave: mockOnSave,
		title: 'Add Diaper Change',
	};

	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: vi.fn((_success, error) => {
					if (error) {
						error({ code: 2, POSITION_UNAVAILABLE: 2 });
					}
				}),
			},
		});
	});

	afterEach(() => {
		cleanup();
		vi.unstubAllGlobals();
	});

	it('renders with initial data and calls onSave when submitted', async () => {
		const initialChange: DiaperChange = {
			containsStool: true,
			containsUrine: true,
			id: '1',
			leakage: false,
			notes: 'Some notes',
			pottyStool: false,
			pottyUrine: false,
			temperature: 37,
			timestamp: '2023-10-27T10:00:00.000Z',
		};

		render(<DiaperForm {...baseProps} change={initialChange} />);

		expect(screen.getByLabelText(/temperature/i)).toHaveValue(98.6);
		expect(screen.getByLabelText(/notes/i)).toHaveValue('Some notes');

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedChange = mockOnSave.mock.calls[0][0];
		expect(savedChange.containsStool).toBe(true);
		expect(savedChange.containsUrine).toBe(true);
		expect(savedChange.temperature).toBe(37);
		expect(savedChange.notes).toBe('Some notes');
		expect(savedChange.id).toBe('1');
	});

	it('allows toggling urine and stool', async () => {
		render(<DiaperForm {...baseProps} />);

		fireEvent.click(screen.getByTestId('toggle-diaper-urine'));
		fireEvent.click(screen.getByTestId('toggle-diaper-stool'));
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedChange = mockOnSave.mock.calls[0][0];
		expect(savedChange.containsUrine).toBe(false);
		expect(savedChange.containsStool).toBe(true);
	});

	it('renders temperature in Celsius for German locale', () => {
		const initialChange: DiaperChange = {
			containsStool: true,
			containsUrine: true,
			id: '1',
			leakage: false,
			notes: 'Some notes',
			pottyStool: false,
			pottyUrine: false,
			temperature: 36.5,
			timestamp: '2023-10-27T10:00:00.000Z',
		};

		render(
			<I18nContext.Provider
				value={{ locale: 'de-DE', setLocale: async () => {} }}
			>
				<DiaperForm {...baseProps} change={initialChange} />
			</I18nContext.Provider>,
		);

		expect(screen.getByLabelText(/temperature/i)).toHaveValue(36.5);
	});

	it('handles potty toggles, leakage, and abnormal temperature warning', async () => {
		render(
			<I18nContext.Provider
				value={{ locale: 'de-DE', setLocale: async () => {} }}
			>
				<DiaperForm {...baseProps} />
			</I18nContext.Provider>,
		);

		// Test potty toggles
		const pottyUrine = screen.getByTestId('toggle-potty-urine');
		const pottyStool = screen.getByTestId('toggle-potty-stool');
		fireEvent.click(pottyUrine);
		fireEvent.click(pottyStool);

		// Test leakage switch - use role switch to avoid multiple label matches if any
		const leakageSwitch = screen.getByRole('switch', { name: /leaked/i });
		fireEvent.click(leakageSwitch);

		// Test abnormal temperature warning
		const tempInput = screen.getByLabelText(/temperature/i);
		fireEvent.change(tempInput, { target: { value: '38.5' } });
		expect(
			screen.getByText(/warning: temperature outside normal range/i),
		).toBeInTheDocument();

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedChange = mockOnSave.mock.calls[0][0];
		expect(savedChange.pottyUrine).toBe(true);
		expect(savedChange.pottyStool).toBe(true);
		expect(savedChange.leakage).toBe(true);
		expect(savedChange.temperature).toBe(38.5);
	});

	it('opens and closes the log purchase dialog', async () => {
		render(<DiaperForm {...baseProps} />);

		fireEvent.click(screen.getByRole('button', { name: /log purchase/i }));

		const dialog = await screen.findByRole('dialog', { name: /log purchase/i });
		expect(dialog).toBeInTheDocument();

		const cancelButton = within(dialog).getByRole('button', {
			name: /cancel/i,
		});
		fireEvent.click(cancelButton);

		await waitFor(() => {
			expect(
				screen.queryByRole('dialog', { name: /log purchase/i }),
			).not.toBeInTheDocument();
		});
	});

	it('logs a purchase for a disposable product and selects it', async () => {
		const user = userEvent.setup();
		render(<DiaperForm {...baseProps} />);

		await user.click(screen.getByRole('button', { name: /log purchase/i }));

		const dialog = await screen.findByRole('dialog', { name: /log purchase/i });
		expect(
			within(dialog).getByRole('link', { name: /missing a product/i }),
		).toHaveAttribute('href', '/settings/diapers');

		const saveButton = within(dialog).getByRole('button', { name: /save/i });
		await user.type(within(dialog).getByLabelText(/number of diapers/i), '44');
		await user.type(within(dialog).getByLabelText(/total price/i), '11');
		// No product selected yet.
		expect(saveButton).toBeDisabled();

		await user.click(
			within(dialog).getByLabelText(/product/i, { selector: 'button' }),
		);
		const options = await screen.findAllByRole('option');
		// Only active disposable products can be bought.
		expect(options.map((option) => option.textContent)).toEqual(['Product 1']);
		await user.click(options[0]);
		await user.click(saveButton);

		await waitFor(() => {
			expect(mockUpsertPurchase).toHaveBeenCalledWith(
				expect.objectContaining({
					diaperCount: 44,
					diaperProductId: '1',
					totalPrice: 11,
				}),
			);
		});
		await waitFor(() => {
			expect(
				screen.queryByRole('dialog', { name: /log purchase/i }),
			).not.toBeInTheDocument();
		});
	});

	it('automatically fetches location when adding a new diaper entry within 15 mins', async () => {
		const store = createTestStore();
		const mockGetCurrentPosition = vi.fn((success) => {
			success({
				coords: {
					latitude: 52.52,
					longitude: 13.405,
				},
			});
		});

		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: mockGetCurrentPosition,
			},
		});

		render(
			<TinyBaseTestWrapper store={store}>
				<DiaperForm {...baseProps} />
			</TinyBaseTestWrapper>,
		);

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedChange = mockOnSave.mock.calls[0][0];
		expect(mockGetCurrentPosition).toHaveBeenCalled();
		expect(savedChange.locationLatitude).toBe(52.52);
		expect(savedChange.locationLongitude).toBe(13.405);
		expect(mockOnClose).toHaveBeenCalledTimes(1);
	});

	it('disables location tracking setting when location permission is denied', async () => {
		const store = createTestStore();
		store.setValue(STORE_VALUE_LOCATION_TRACKING, true);

		const mockGetCurrentPosition = vi.fn((_success, error) => {
			error({
				code: 1, // PERMISSION_DENIED
				PERMISSION_DENIED: 1,
			});
		});

		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: mockGetCurrentPosition,
			},
		});

		render(
			<TinyBaseTestWrapper store={store}>
				<DiaperForm {...baseProps} />
			</TinyBaseTestWrapper>,
		);

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		expect(store.getValue(STORE_VALUE_LOCATION_TRACKING)).toBe(false);
	});

	it('preserves existing location when editing an entry without fetching location', async () => {
		const mockGetCurrentPosition = vi.fn();
		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: mockGetCurrentPosition,
			},
		});

		const initialChange: DiaperChange = {
			containsStool: true,
			containsUrine: true,
			id: '1',
			locationLatitude: 10.123,
			locationLongitude: 20.456,
			timestamp: '2023-10-27T10:00:00.000Z',
		};

		render(<DiaperForm {...baseProps} change={initialChange} />);

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedChange = mockOnSave.mock.calls[0][0];
		expect(mockGetCurrentPosition).not.toHaveBeenCalled();
		expect(savedChange.locationLatitude).toBe(10.123);
		expect(savedChange.locationLongitude).toBe(20.456);
	});

	it('improves test coverage for archived products, dropdown selection, and dialog dismissal', async () => {
		const user = userEvent.setup();

		// 1. Test filtering of archived products (not selected / not current)
		{
			render(<DiaperForm {...baseProps} />);
			const selectTrigger = screen.getByRole('combobox', { name: /product/i });
			await user.click(selectTrigger);

			expect(
				await screen.findByRole('option', { name: 'Product 1' }),
			).toBeInTheDocument();
			expect(
				screen.queryByRole('option', { name: 'Archived Product' }),
			).not.toBeInTheDocument();
			cleanup();
		}

		// 2. Test inclusion of archived product when it is the current/selected product
		{
			const initialChange: DiaperChange = {
				containsStool: true,
				containsUrine: true,
				diaperProductId: 'archived-id',
				id: '1',
				leakage: false,
				notes: '',
				pottyStool: false,
				pottyUrine: false,
				temperature: 37,
				timestamp: '2023-10-27T10:00:00.000Z',
			};

			render(<DiaperForm {...baseProps} change={initialChange} />);
			const selectTrigger = screen.getByRole('combobox', { name: /product/i });
			await user.click(selectTrigger);

			expect(
				await screen.findByRole('option', { name: 'Archived Product' }),
			).toBeInTheDocument();
			cleanup();
		}

		// 3. Test selecting a product from the dropdown
		{
			render(<DiaperForm {...baseProps} />);
			const selectTrigger = screen.getByRole('combobox', { name: /product/i });
			await user.click(selectTrigger);

			const option = await screen.findByRole('option', { name: 'Product 1' });
			await user.click(option);

			expect(selectTrigger).toHaveTextContent('Product 1');

			fireEvent.click(screen.getByTestId('save-button'));
			await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
			const savedChange = mockOnSave.mock.calls[0][0];
			expect(savedChange.diaperProductId).toBe('1');
			cleanup();
		}

		// 4. Test closing the log purchase dialog via onOpenChange(false)
		{
			render(<DiaperForm {...baseProps} />);
			await user.click(screen.getByRole('button', { name: /log purchase/i }));

			const dialog = await screen.findByRole('dialog', {
				name: /log purchase/i,
			});
			expect(dialog).toBeInTheDocument();

			// Trigger escape key on the dialog to simulate closing via onOpenChange(false)
			fireEvent.keyDown(dialog, { code: 'Escape', key: 'Escape' });

			await waitFor(() => {
				expect(
					screen.queryByRole('dialog', { name: /log purchase/i }),
				).not.toBeInTheDocument();
			});
		}
	});
});
