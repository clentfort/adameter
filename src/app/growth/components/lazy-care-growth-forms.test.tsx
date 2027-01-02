import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { createStore } from 'tinybase';
import { Provider } from 'tinybase/ui-react';
import { afterEach, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import { getToothRowId } from '@/types/teething';
import {
	LazyCareGrowthForm,
	LazyCareTeethingForm,
} from './lazy-care-growth-forms';

vi.mock('./care-growth-form', () => {
	throw new Error('Offline');
});
vi.mock('./care-teething-form', () => {
	throw new Error('Offline');
});

afterEach(() => localStorage.clear());

function setupStore() {
	const store = createStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'mika', { name: 'Mika' });
	store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
	localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'mika');
	return store;
}

it('falls back to Classic fields but saves for the originally selected child', async () => {
	const store = setupStore();
	const onClose = vi.fn();
	render(
		<Provider store={store}>
			<Suspense fallback={null}>
				<LazyCareGrowthForm
					initialProfileId="ada"
					onClose={onClose}
					title="Add Growth Entry"
				/>
			</Suspense>
		</Provider>,
	);
	fireEvent.change(await screen.findByLabelText('Weight (g)'), {
		target: { value: '3500' },
	});
	expect(screen.queryByRole('radio')).toBeNull();
	fireEvent.click(screen.getByRole('button', { name: 'Save' }));
	await waitFor(() => expect(onClose).toHaveBeenCalled());
	expect(Object.values(store.getTable(TABLE_IDS.GROWTH_MEASUREMENTS))).toEqual([
		expect.objectContaining({ profileId: 'ada', weight: 3500 }),
	]);
});

it('does not retarget a stale tooth edit when the preview chunk is unavailable', async () => {
	const store = setupStore();
	const onClose = vi.fn();
	const tooth = {
		date: '2025-01-01T12:00:00.000Z',
		profileId: 'ada',
		toothId: 51,
	};
	const siblingId = getToothRowId('mika', 51);
	store.setRow(TABLE_IDS.TEETHING, siblingId, {
		date: tooth.date,
		profileId: 'mika',
		toothId: 51,
	});
	render(
		<Provider store={store}>
			<Suspense fallback={null}>
				<LazyCareTeethingForm onClose={onClose} tooth={tooth} />
			</Suspense>
		</Provider>,
	);
	fireEvent.change(await screen.findByLabelText('Notes'), {
		target: { value: 'Stale notes' },
	});
	fireEvent.click(screen.getByRole('button', { name: 'Save' }));
	expect(await screen.findByRole('alert')).toHaveTextContent(
		'no longer available',
	);
	expect(store.getRow(TABLE_IDS.TEETHING, siblingId)).toEqual({
		date: tooth.date,
		profileId: 'mika',
		toothId: 51,
	});
	expect(store.hasRow(TABLE_IDS.TEETHING, getToothRowId('ada', 51))).toBe(
		false,
	);
	expect(onClose).not.toHaveBeenCalled();
});
