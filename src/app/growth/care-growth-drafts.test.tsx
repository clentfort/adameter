import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import { createMergeableStore } from 'tinybase';
import { Provider } from 'tinybase/ui-react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TinybaseIndexesProvider } from '@/contexts/tinybase-indexes-context';
import { STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import { getToothRowId } from '@/types/teething';
import GrowthPage from './page';

const date = '2025-01-01T12:00:00.000Z';

function createHousehold() {
	const store = createMergeableStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'mika', {
		name: 'Mika',
		trackDiapers: false,
		trackFeeding: false,
	});
	store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
	return store;
}

function renderGrowth(store: ReturnType<typeof createHousehold>) {
	return render(
		<Provider store={store}>
			<TinybaseIndexesProvider>
				<GrowthPage />
			</TinybaseIndexesProvider>
		</Provider>,
	);
}

function browse(profileId: string) {
	act(() => {
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, profileId);
		window.dispatchEvent(
			new StorageEvent('storage', { key: STORAGE_KEYS.SELECTED_PROFILE_ID }),
		);
	});
}

async function openHistoryEdit() {
	fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
	fireEvent.click(await screen.findByText('Edit', { exact: true }));
	return within(await screen.findByRole('dialog'));
}

async function openTooth(id: number) {
	fireEvent.click(screen.getByTestId('tooth-button'));
	fireEvent.click(screen.getByRole('button', { name: String(id) }));
	return within(await screen.findByRole('dialog', { name: /Edit Teething/ }));
}

describe('Preview growth drafts', () => {
	beforeEach(() => {
		localStorage.setItem(STORAGE_KEYS.CARE_LAYOUT, 'true');
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'ada');
	});

	afterEach(() => {
		cleanup();
		localStorage.clear();
	});

	it('validates measurements and saves the values for the draft child without switching history', async () => {
		const store = createHousehold();
		renderGrowth(store);
		fireEvent.click(screen.getByTestId('growth-button'));
		const dialog = within(await screen.findByRole('dialog'));
		expect(dialog.getByRole('radio', { name: 'Ada' })).toBeChecked();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Ada' }));
		expect(
			await dialog.findByText(/please enter at least a weight/i),
		).toBeVisible();
		expect(store.getRowIds(TABLE_IDS.GROWTH_MEASUREMENTS)).toHaveLength(0);
		fireEvent.change(dialog.getByLabelText('Weight (g)'), {
			target: { value: '3500' },
		});
		fireEvent.change(dialog.getByLabelText('Notes (optional)'), {
			target: { value: 'First weight' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		expect(dialog.getByLabelText('Weight (g)')).toHaveValue(3500);
		expect(dialog.getByLabelText('Notes (optional)')).toHaveValue(
			'First weight',
		);
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(store.getRowIds(TABLE_IDS.GROWTH_MEASUREMENTS)).toHaveLength(1),
		);
		expect(
			Object.values(store.getTable(TABLE_IDS.GROWTH_MEASUREMENTS))[0],
		).toMatchObject({
			notes: 'First weight',
			profileId: 'mika',
			weight: 3500,
		});
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('ada');
		expect(screen.queryByTestId('growth-history-entry')).toBeNull();
	});

	it('does not silently retarget a measurement when the draft child is removed', async () => {
		const store = createHousehold();
		renderGrowth(store);
		fireEvent.click(screen.getByTestId('growth-button'));
		const dialog = within(await screen.findByRole('dialog'));
		fireEvent.change(dialog.getByLabelText('Weight (g)'), {
			target: { value: '3500' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		act(() => {
			store.delRow(TABLE_IDS.PROFILES, 'mika');
		});
		fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
		expect(await dialog.findByRole('alert')).toHaveTextContent(
			'no longer available',
		);
		expect(store.getRowIds(TABLE_IDS.GROWTH_MEASUREMENTS)).toHaveLength(0);
		fireEvent.click(dialog.getByRole('radio', { name: 'Ada' }));
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Ada' }));
		await waitFor(() =>
			expect(store.getRowIds(TABLE_IDS.GROWTH_MEASUREMENTS)).toHaveLength(1),
		);
		expect(
			Object.values(store.getTable(TABLE_IDS.GROWTH_MEASUREMENTS))[0],
		).toMatchObject({
			profileId: 'ada',
			weight: 3500,
		});
	});

	it('keeps an edit open over an empty sibling history and moves the original measurement on explicit selection', async () => {
		const store = createHousehold();
		store.setRow(TABLE_IDS.GROWTH_MEASUREMENTS, 'one', {
			date,
			profileId: 'ada',
			weight: 3500,
		});
		renderGrowth(store);
		const dialog = await openHistoryEdit();
		browse('mika');
		expect(dialog.getByRole('radio', { name: 'Ada' })).toBeChecked();
		fireEvent.change(dialog.getByLabelText('Height (cm)'), {
			target: { value: '52.5' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(store.getRow(TABLE_IDS.GROWTH_MEASUREMENTS, 'one')).toMatchObject({
				height: 52.5,
				profileId: 'mika',
				weight: 3500,
			}),
		);
		expect(store.getRowIds(TABLE_IDS.GROWTH_MEASUREMENTS)).toEqual(['one']);
	});

	it('does not recreate a removed measurement while its draft stays open', async () => {
		const store = createHousehold();
		store.setRow(TABLE_IDS.GROWTH_MEASUREMENTS, 'one', {
			date,
			profileId: 'ada',
			weight: 3500,
		});
		renderGrowth(store);
		const dialog = await openHistoryEdit();
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		act(() => {
			store.delRow(TABLE_IDS.GROWTH_MEASUREMENTS, 'one');
		});
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		expect(await dialog.findByRole('alert')).toHaveTextContent(
			'no longer available',
		);
		expect(store.getRowIds(TABLE_IDS.GROWTH_MEASUREMENTS)).toHaveLength(0);
	});

	it('adds an eruption through the tooth map without overwriting a sibling’s scoped row', async () => {
		const store = createHousehold();
		const siblingId = getToothRowId('mika', 51);
		store.setRow(TABLE_IDS.TEETHING, siblingId, {
			date,
			notes: 'Sibling tooth',
			profileId: 'mika',
			toothId: 51,
		});
		renderGrowth(store);
		const dialog = await openTooth(51);
		expect(dialog.getByRole('radio', { name: 'Ada' })).toBeChecked();
		fireEvent.change(dialog.getByLabelText('Eruption Date'), {
			target: { value: '2025-02-01' },
		});
		fireEvent.change(dialog.getByLabelText('Notes'), {
			target: { value: 'Another first tooth' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		expect(await dialog.findByRole('alert')).toHaveTextContent(
			'already has a record',
		);
		fireEvent.click(dialog.getByRole('radio', { name: 'Ada' }));
		browse('mika');
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Ada' }));
		await waitFor(() =>
			expect(store.getRowIds(TABLE_IDS.TEETHING)).toHaveLength(2),
		);
		const rows = store.getTable(TABLE_IDS.TEETHING);
		expect(rows[siblingId]).toMatchObject({
			notes: 'Sibling tooth',
			profileId: 'mika',
		});
		expect(rows[getToothRowId('ada', 51)]).toMatchObject({
			date: '2025-02-01T12:00:00.000Z',
			notes: 'Another first tooth',
			profileId: 'ada',
			toothId: 51,
		});
	});

	it('moves an eruption to the new child’s scoped row and clears the old one', async () => {
		const store = createHousehold();
		const sourceId = getToothRowId('ada', 51);
		const targetId = getToothRowId('mika', 51);
		store.setRow(TABLE_IDS.TEETHING, sourceId, {
			date,
			profileId: 'ada',
			toothId: 51,
		});
		renderGrowth(store);
		const dialog = await openHistoryEdit();
		expect(dialog.getByRole('radio', { name: 'Ada' })).toBeChecked();
		expect(dialog.getByRole('button', { name: 'Clear' })).toBeEnabled();
		fireEvent.change(dialog.getByLabelText('Notes'), {
			target: { value: 'Corrected owner' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		expect(dialog.queryByRole('button', { name: 'Clear' })).toBeNull();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(store.getRow(TABLE_IDS.TEETHING, targetId)).toMatchObject({
				date,
				notes: 'Corrected owner',
				profileId: 'mika',
				toothId: 51,
			}),
		);
		expect(store.getRow(TABLE_IDS.TEETHING, sourceId)).toMatchObject({
			profileId: 'ada',
			toothId: 51,
		});
		expect(store.getCell(TABLE_IDS.TEETHING, sourceId, 'date')).toBeUndefined();
		expect(
			store.getCell(TABLE_IDS.TEETHING, sourceId, 'notes'),
		).toBeUndefined();
	});
});
