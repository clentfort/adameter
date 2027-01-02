import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMergeableStore } from 'tinybase';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/contexts/i18n-context';
import { TinybaseIndexesProvider } from '@/contexts/tinybase-indexes-context';
import { STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_LOCATION_TRACKING,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import { TinyBaseTestWrapper } from '@/test-utils/tinybase-test-wrapper';
import EventsPage from './page';

vi.mock('next/navigation', () => ({
	useRouter: () => ({}),
	useSearchParams: () => new URLSearchParams(),
}));

function browse(profileId: string) {
	act(() => {
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, profileId);
		window.dispatchEvent(
			new StorageEvent('storage', { key: STORAGE_KEYS.SELECTED_PROFILE_ID }),
		);
	});
}

async function openEventDialog({
	locationTracking = false,
	preview = true,
}: { locationTracking?: boolean; preview?: boolean } = {}) {
	const store = createMergeableStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', {
		color: 'bg-blue-500',
		name: 'Ada',
	});
	store.setRow(TABLE_IDS.PROFILES, 'mika', {
		color: 'bg-pink-500',
		name: 'Mika',
	});
	store.setValue(STORE_VALUE_LOCATION_TRACKING, locationTracking);
	localStorage.setItem(STORAGE_KEYS.CARE_LAYOUT, String(preview));
	browse('mika');
	const { unmount } = render(
		<I18nProvider>
			<TinyBaseTestWrapper store={store}>
				<TinybaseIndexesProvider>
					<EventsPage />
				</TinybaseIndexesProvider>
			</TinyBaseTestWrapper>
		</I18nProvider>,
	);
	const user = userEvent.setup();
	await user.click(screen.getByRole('button', { name: 'Add Entry' }));
	await screen.findByRole('dialog', { name: 'Add Event Entry' });
	return { store, unmount, user };
}

function deferLocation() {
	let onLocation: PositionCallback | undefined;
	const request = vi.fn((success: PositionCallback) => {
		onLocation = success;
	});
	vi.stubGlobal('navigator', {
		...navigator,
		geolocation: { getCurrentPosition: request },
	});
	return {
		request,
		resolve: async () => {
			expect(onLocation).toBeDefined();
			await act(async () => {
				onLocation?.({
					coords: { latitude: 52.52, longitude: 13.405 },
				} as GeolocationPosition);
			});
		},
	};
}

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	localStorage.removeItem(STORAGE_KEYS.CARE_LAYOUT);
	localStorage.removeItem(STORAGE_KEYS.SELECTED_PROFILE_ID);
});

describe('Add event', () => {
	it('preserves the Classic dialog and saves for the browsed child', async () => {
		const { store, user } = await openEventDialog({ preview: false });
		expect(
			screen.queryByRole('checkbox', { name: 'Mika' }),
		).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
		await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Teething');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await waitFor(() =>
			expect(Object.values(store.getTable(TABLE_IDS.EVENTS))).toEqual([
				expect.objectContaining({ profileId: 'mika', title: 'Teething' }),
			]),
		);
	});

	it('defaults to the current child, allows selecting another, and pins the named Save action', async () => {
		const { store, user } = await openEventDialog();
		expect(screen.getByRole('checkbox', { name: 'Mika' })).toBeChecked();
		expect(screen.getByRole('button', { name: 'Save for Mika' })).toBeEnabled();
		await user.type(
			screen.getByRole('textbox', { name: 'Title' }),
			'Vaccination',
		);
		await user.click(screen.getByRole('checkbox', { name: 'Ada' }));
		expect(
			screen.getByRole('button', { name: 'Save for 2 children' }),
		).toBeEnabled();
		await user.click(screen.getByRole('checkbox', { name: 'Mika' }));
		const save = screen.getByRole('button', { name: 'Save for Ada' });
		expect(screen.getByTestId('care-dialog-fields')).not.toContainElement(save);
		await user.click(save);
		await waitFor(() =>
			expect(Object.values(store.getTable(TABLE_IDS.EVENTS))).toEqual([
				expect.objectContaining({ profileId: 'ada', title: 'Vaccination' }),
			]),
		);
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('mika');
	});

	it('creates separate copies in one transaction, including exclusions, and edits and deletes only one copy', async () => {
		const { store, user } = await openEventDialog();
		const columns = vi.fn(() => store.getRowIds(TABLE_IDS.EVENTS));
		store.addTableListener(TABLE_IDS.EVENTS, columns);
		expect(screen.getByRole('checkbox', { name: 'Mika' })).toBeChecked();
		await user.click(screen.getByRole('checkbox', { name: 'Mika' }));
		expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
		await user.click(screen.getByRole('checkbox', { name: 'Ada' }));
		await user.click(screen.getByRole('checkbox', { name: 'Mika' }));
		await user.type(
			screen.getByRole('textbox', { name: 'Title' }),
			'Road trip',
		);
		await user.type(
			screen.getByRole('textbox', { name: 'Description (optional)' }),
			'Shared notes',
		);
		await user.click(
			screen.getByRole('switch', { name: 'Exclude from records' }),
		);
		await user.click(
			screen.getByRole('button', { name: 'Save for 2 children' }),
		);
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);

		const ids = store.getRowIds(TABLE_IDS.EVENTS);
		expect(columns).toHaveBeenCalledTimes(1);
		expect(columns).toHaveReturnedWith(ids);
		expect(ids).toHaveLength(2);
		expect(Object.values(store.getTable(TABLE_IDS.EVENTS))).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					excludeFromRecords: true,
					notes: 'Shared notes',
					profileId: 'ada',
					title: 'Road trip',
				}),
				expect.objectContaining({
					excludeFromRecords: true,
					notes: 'Shared notes',
					profileId: 'mika',
					title: 'Road trip',
				}),
			]),
		);
		const adaEvent = ids.find(
			(id) => store.getCell(TABLE_IDS.EVENTS, id, 'profileId') === 'ada',
		)!;
		const original = store.getRow(TABLE_IDS.EVENTS, adaEvent);
		expect(screen.getAllByTestId('event-entry')).toHaveLength(1);
		fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
		await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
		const edit = within(
			await screen.findByRole('dialog', { name: 'Edit Event Entry' }),
		);
		expect(edit.getByRole('radio', { name: 'Mika' })).toBeChecked();
		const title = edit.getByRole('textbox', { name: 'Title' });
		await user.clear(title);
		await user.type(title, 'Edited trip');
		await user.click(edit.getByRole('button', { name: 'Save for Mika' }));
		expect(await screen.findByText('Edited trip')).toBeVisible();
		expect(store.getRow(TABLE_IDS.EVENTS, adaEvent)).toEqual(original);

		fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
		await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
		await user.click(
			within(screen.getByRole('alertdialog')).getByRole('button', {
				name: 'Delete',
			}),
		);
		expect(store.getRowIds(TABLE_IDS.EVENTS)).toEqual([adaEvent]);
		expect(store.getRow(TABLE_IDS.EVENTS, adaEvent)).toEqual(original);
	});

	it('corrects the child on an existing event without creating another entry', async () => {
		const { store, user } = await openEventDialog();
		await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Teething');
		await user.click(screen.getByRole('button', { name: 'Save for Mika' }));
		await screen.findByTestId('event-entry');
		const [id] = store.getRowIds(TABLE_IDS.EVENTS);
		fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
		await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
		const edit = within(
			await screen.findByRole('dialog', { name: 'Edit Event Entry' }),
		);
		await user.click(edit.getByRole('radio', { name: 'Ada' }));
		await user.click(edit.getByRole('button', { name: 'Save for Ada' }));
		await waitFor(() =>
			expect(store.getCell(TABLE_IDS.EVENTS, id, 'profileId')).toBe('ada'),
		);
		expect(store.getRowIds(TABLE_IDS.EVENTS)).toEqual([id]);
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('mika');
	});

	it('does not retarget, duplicate, or dismiss an event while location is pending', async () => {
		const location = deferLocation();
		const { store, user } = await openEventDialog({ locationTracking: true });
		await user.type(
			screen.getByRole('textbox', { name: 'Title' }),
			'New event',
		);
		const save = screen.getByRole('button', { name: 'Save for Mika' });
		const form = save.closest('form')!;
		fireEvent.submit(form);
		fireEvent.submit(form);
		await waitFor(() => expect(save).toBeDisabled());
		await user.keyboard('{Escape}');
		browse('ada');
		expect(
			screen.getByRole('button', { name: 'Save for Mika' }),
		).toBeDisabled();
		expect(store.getRowIds(TABLE_IDS.EVENTS)).toHaveLength(0);
		await location.resolve();
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(location.request).toHaveBeenCalledTimes(1);
		expect(Object.values(store.getTable(TABLE_IDS.EVENTS))).toEqual([
			expect.objectContaining({
				locationLatitude: 52.52,
				locationLongitude: 13.405,
				profileId: 'mika',
			}),
		]);
	});

	it('keeps the draft and saves nothing if a selected child disappears during location lookup', async () => {
		const location = deferLocation();
		const { store, user } = await openEventDialog({ locationTracking: true });
		await user.click(screen.getByRole('checkbox', { name: 'Ada' }));
		await user.type(
			screen.getByRole('textbox', { name: 'Title' }),
			'New event',
		);
		await user.click(
			screen.getByRole('button', { name: 'Save for 2 children' }),
		);
		act(() => {
			store.delRow(TABLE_IDS.PROFILES, 'ada');
		});
		await location.resolve();
		expect(store.getRowIds(TABLE_IDS.EVENTS)).toHaveLength(0);
		expect(screen.getByRole('alert')).toHaveTextContent(
			'A selected child is no longer available. Update your selection.',
		);
		expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
			'New event',
		);
		await user.click(screen.getByRole('checkbox', { name: 'Unavailable' }));
		await user.click(screen.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(Object.values(store.getTable(TABLE_IDS.EVENTS))).toEqual([
				expect.objectContaining({ profileId: 'mika', title: 'New event' }),
			]),
		);
	});

	it('does not save after the preview dialog is unmounted mid-submit', async () => {
		const location = deferLocation();
		const { store, unmount, user } = await openEventDialog({
			locationTracking: true,
		});
		await user.type(
			screen.getByRole('textbox', { name: 'Title' }),
			'New event',
		);
		await user.click(screen.getByRole('button', { name: 'Save for Mika' }));
		unmount();
		await location.resolve();
		expect(store.getRowIds(TABLE_IDS.EVENTS)).toHaveLength(0);
	});
});
