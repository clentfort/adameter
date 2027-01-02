import type { ReactNode } from 'react';
import type { MergeableStore } from 'tinybase';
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
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import FeedingPage from '@/app/feeding/page';
import { DataSynchronizationContext } from '@/contexts/data-synchronization-context';
import { TinybaseIndexesProvider } from '@/contexts/tinybase-indexes-context';
import { STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_SELECTED_PROFILE_ID,
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import { TinyBaseTestWrapper } from '@/test-utils/tinybase-test-wrapper';
import DiaperForm from './components/diaper-form';
import DiaperPage from './page';

const replace = vi.hoisted(() => vi.fn());
let search = '';
vi.mock('next/navigation', () => ({
	useRouter: () => ({ replace }),
	useSearchParams: () => new URLSearchParams(search),
}));

// The pages load these on demand, which can take a while on a busy machine.
beforeAll(async () => {
	await import('./care-diaper-page');
	await import('@/app/feeding/care-feeding-page');
});

function createHousehold() {
	const store = createMergeableStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'mika', { name: 'Mika' });
	store.setValue(STORE_VALUE_SELECTED_PROFILE_ID, 'ada');
	store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
	return store;
}

function renderInRoom(store: MergeableStore, page: ReactNode) {
	function Room({ children }: { children: ReactNode }) {
		return (
			<DataSynchronizationContext.Provider
				value={{
					isHydrated: true,
					joinRoom() {},
					joinStrategy: 'merge',
					leaveRoom() {},
					resetJoinStrategy() {},
					room: 'synthetic-household',
				}}
			>
				<TinyBaseTestWrapper store={store}>
					<TinybaseIndexesProvider>{children}</TinybaseIndexesProvider>
				</TinyBaseTestWrapper>
			</DataSynchronizationContext.Provider>
		);
	}
	return render(page, { wrapper: Room });
}

function browse(profileId: string) {
	act(() => {
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, profileId);
		window.dispatchEvent(
			new StorageEvent('storage', {
				key: STORAGE_KEYS.SELECTED_PROFILE_ID,
				newValue: profileId,
			}),
		);
	});
}

function seedDiaperProducts(store: MergeableStore) {
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'ada-disposable', {
		isReusable: false,
		name: 'Ada Disposable',
		profileId: 'ada',
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'mika-disposable', {
		isReusable: false,
		name: 'Mika Disposable',
		profileId: 'mika',
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'shared-cloth', {
		isReusable: true,
		name: 'Cotton',
		profileId: 'ada',
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'mika-cloth', {
		isReusable: true,
		name: 'Cotton',
		profileId: 'mika',
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'archived-cloth', {
		archived: true,
		isReusable: true,
		name: 'Old Cloth',
		profileId: 'ada',
	});
	for (const id of ['ada', 'mika']) {
		store.setRow(TABLE_IDS.DIAPER_CHANGES, `change-${id}`, {
			containsStool: false,
			containsUrine: true,
			diaperProductId: `${id}-disposable`,
			profileId: id,
			timestamp: new Date().toISOString(),
		});
	}
}

function seedFeeding(store: MergeableStore) {
	const startTime = new Date(Date.now() - 3_600_000).toISOString();
	store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'ada-feed', {
		amount: 80,
		contents: 'breastMilk',
		endTime: startTime,
		profileId: 'ada',
		startTime,
		type: 'bottle',
	});
	store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'mika-feed', {
		amount: 90,
		contents: 'formula',
		endTime: startTime,
		profileId: 'mika',
		startTime,
		type: 'bottle',
	});
}

async function openEdit(entry: HTMLElement) {
	fireEvent.click(within(entry).getByRole('button', { name: 'Actions' }));
	fireEvent.click(await screen.findByText('Edit', { exact: true }));
	return screen.findByRole('dialog');
}

describe('Preview care drafts with two children in a room', () => {
	beforeEach(() => {
		localStorage.clear();
		localStorage.setItem(STORAGE_KEYS.CARE_LAYOUT, 'true');
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'ada');
		replace.mockClear();
		search = '';
	});

	afterEach(() => {
		cleanup();
		localStorage.clear();
	});

	it('switches the diaper draft independently and saves the same reusable stash id on the room row', async () => {
		const store = createHousehold();
		seedDiaperProducts(store);
		const peer = createMergeableStore();
		peer.merge(store);
		renderInRoom(store, <DiaperPage />);
		fireEvent.click(await screen.findByTestId('quick-urine-button'));
		const dialog = within(await screen.findByRole('dialog'));
		const product = (name: string) =>
			dialog.queryByRole('button', { name, pressed: true });
		expect(product('Ada Disposable')).toBeVisible();
		fireEvent.change(dialog.getByLabelText('Notes'), {
			target: { value: 'Keep my note' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		expect(product('Mika Disposable')).toBeVisible();
		expect(dialog.getByLabelText('Notes')).toHaveValue('Keep my note');
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('ada');
		expect(screen.queryByRole('button', { name: 'Log purchase' })).toBeNull();
		const user = userEvent.setup();
		// The other child's size is not offered, only reachable.
		expect(dialog.queryByRole('button', { name: 'Ada Disposable' })).toBeNull();
		await user.click(dialog.getByRole('button', { name: 'Other' }));
		expect(
			await screen.findByRole('option', { name: 'Ada Disposable' }),
		).toBeVisible();
		expect(screen.queryByRole('option', { name: 'Old Cloth' })).toBeNull();
		const [shared, separate] = screen.getAllByRole('option', {
			name: 'Cotton',
		});
		expect(separate).toBeVisible();
		await user.click(shared!);
		expect(product('Cotton')).toBeVisible();
		act(() => store.setCell(TABLE_IDS.PROFILES, 'mika', 'color', 'green'));
		expect(dialog.getByRole('radio', { name: 'Mika' })).toBeChecked();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(store.getRowIds(TABLE_IDS.DIAPER_CHANGES)).toHaveLength(3),
		);
		const id = store
			.getRowIds(TABLE_IDS.DIAPER_CHANGES)
			.find((key) => !key.startsWith('change-'))!;
		peer.merge(store);
		expect(peer.getRow(TABLE_IDS.DIAPER_CHANGES, id)).toMatchObject({
			diaperProductId: 'shared-cloth',
			notes: 'Keep my note',
			profileId: 'mika',
		});
		expect(peer.getValue(STORE_VALUE_SELECTED_PROFILE_ID)).toBe('ada');
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('ada');
	});

	it('keeps a stored archived product on edit, finds household leftovers by near name and shortlists them next time', async () => {
		const store = createHousehold();
		seedDiaperProducts(store);
		store.setCell(
			TABLE_IDS.DIAPER_CHANGES,
			'change-ada',
			'diaperProductId',
			'archived-cloth',
		);
		store.setCell(
			TABLE_IDS.DIAPER_CHANGES,
			'change-ada',
			'timestamp',
			new Date(Date.now() - 3_600_000).toISOString(),
		);
		renderInRoom(store, <DiaperPage />);
		const user = userEvent.setup();
		let dialog = within(
			await openEdit(await screen.findByTestId('diaper-history-entry')),
		);
		expect(
			dialog.getByRole('button', { name: 'Old Cloth', pressed: true }),
		).toBeVisible();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Ada' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
		expect(
			store.getCell(TABLE_IDS.DIAPER_CHANGES, 'change-ada', 'diaperProductId'),
		).toBe('archived-cloth');

		fireEvent.click(screen.getByTestId('quick-urine-button'));
		dialog = within(await screen.findByRole('dialog'));
		await user.click(dialog.getByRole('button', { name: 'Other' }));
		await user.type(
			dialog.getByRole('combobox', { name: 'Search diaper products' }),
			'mika disposabke',
		);
		await user.keyboard('{ArrowDown}{Enter}');
		expect(
			dialog.getByRole('button', { name: 'Mika Disposable', pressed: true }),
		).toBeVisible();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Ada' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

		fireEvent.click(screen.getByTestId('quick-urine-button'));
		dialog = within(await screen.findByRole('dialog'));
		expect(
			dialog.getByRole('button', { name: 'Mika Disposable' }),
		).toBeVisible();
		expect(dialog.queryByRole('button', { name: 'Old Cloth' })).toBeNull();
	});

	it('labels diaper and potty contents separately and hides the product on potty-only history', async () => {
		const store = createHousehold();
		seedDiaperProducts(store);
		store.delRow(TABLE_IDS.DIAPER_CHANGES, 'change-ada');
		const common = {
			containsStool: false,
			containsUrine: false,
			diaperProductId: 'ada-disposable',
			profileId: 'ada',
			timestamp: new Date().toISOString(),
		};
		store.setRow(TABLE_IDS.DIAPER_CHANGES, 'mixed', {
			...common,
			containsUrine: true,
			pottyStool: true,
		});
		store.setRow(TABLE_IDS.DIAPER_CHANGES, 'potty', {
			...common,
			pottyStool: true,
			pottyUrine: true,
		});
		store.setRow(TABLE_IDS.DIAPER_CHANGES, 'dry', common);
		renderInRoom(store, <DiaperPage />);
		const rows = await screen.findAllByTestId('diaper-history-entry');
		const rowWith = (text: string) =>
			within(rows.find((row) => within(row).queryByText(text))!);
		const mixed = rowWith('Diaper: Urine');
		expect(mixed.getByText('Potty: Stool')).toBeVisible();
		expect(mixed.getByText('Ada Disposable')).toBeVisible();
		const potty = rowWith('Potty: Urine & Stool');
		expect(potty.getByText('Potty: Urine & Stool')).toHaveClass('sr-only');
		expect(
			potty.getByText('Urine & Stool', { selector: '[aria-hidden]' }),
		).toBeVisible();
		expect(potty.queryByText('Ada Disposable')).toBeNull();
		expect(rowWith('Dry').getByText('Ada Disposable')).toBeVisible();
		// These are display changes only; old room data is left untouched.
		expect(
			store.getCell(TABLE_IDS.DIAPER_CHANGES, 'potty', 'diaperProductId'),
		).toBe('ada-disposable');
	});

	it('names the eligible child on a disabled diaper route and refuses to retarget if eligibility changes', async () => {
		const store = createHousehold();
		store.setCell(TABLE_IDS.PROFILES, 'ada', 'trackDiapers', false);
		renderInRoom(store, <DiaperPage />);
		fireEvent.click(
			await screen.findByRole('button', { name: 'Add entry for Mika' }),
		);
		const dialog = within(await screen.findByRole('dialog'));
		expect(dialog.getByText('Mika')).toBeInTheDocument();
		act(() => store.setCell(TABLE_IDS.PROFILES, 'mika', 'trackDiapers', false));
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		expect(await dialog.findByRole('alert')).toHaveTextContent(
			'no longer available',
		);
		expect(store.getRowIds(TABLE_IDS.DIAPER_CHANGES)).toHaveLength(0);
		expect(replace).not.toHaveBeenCalled();
	});

	it('edits the stored owner independently, then allows a deliberate same-id diaper correction', async () => {
		const store = createHousehold();
		seedDiaperProducts(store);
		renderInRoom(store, <DiaperPage />);
		const dialog = within(
			await openEdit(await screen.findByTestId('diaper-history-entry')),
		);
		expect(dialog.getByRole('radio', { name: 'Ada' })).toBeChecked();
		browse('mika');
		expect(dialog.getByRole('radio', { name: 'Ada' })).toBeChecked();
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(
				store.getRow(TABLE_IDS.DIAPER_CHANGES, 'change-ada'),
			).toMatchObject({
				diaperProductId: 'mika-disposable',
				profileId: 'mika',
			}),
		);
		expect(store.getRowIds(TABLE_IDS.DIAPER_CHANGES)).toHaveLength(2);
	});

	it('uses the feeding target’s bottle defaults, retains notes, and keeps ownership after a browse switch', async () => {
		const store = createHousehold();
		seedFeeding(store);
		renderInRoom(store, <FeedingPage />);
		fireEvent.click(await screen.findByRole('button', { name: 'Add Entry' }));
		const dialog = within(await screen.findByRole('dialog'));
		expect(dialog.getByTestId('breastMilk-radio')).toBeChecked();
		fireEvent.change(dialog.getByLabelText('Amount drunk (ml)'), {
			target: { value: '100' },
		});
		fireEvent.change(dialog.getByLabelText('Notes'), {
			target: { value: 'Still editing' },
		});
		fireEvent.click(dialog.getByRole('radio', { name: 'Mika' }));
		expect(dialog.getByTestId('formula-radio')).toBeChecked();
		expect(dialog.getByLabelText('Amount drunk (ml)')).toHaveValue(null);
		expect(dialog.getByLabelText('Notes')).toHaveValue('Still editing');
		browse('mika');
		await act(async () =>
			store.setCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding', false),
		);
		browse('ada');
		expect(dialog.getByText('Mika')).toBeInTheDocument();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Mika' }));
		await waitFor(() =>
			expect(store.getRowIds(TABLE_IDS.FEEDING_SESSIONS)).toHaveLength(3),
		);
		const id = store
			.getRowIds(TABLE_IDS.FEEDING_SESSIONS)
			.find((key) => !key.endsWith('-feed'))!;
		expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, id)).toMatchObject({
			contents: 'formula',
			notes: 'Still editing',
			profileId: 'mika',
		});
		expect(
			store.getCell(TABLE_IDS.FEEDING_SESSIONS, id, 'amount'),
		).toBeUndefined();
		expect(
			await screen.findByRole('button', { name: 'Switch to Mika' }),
		).toBeVisible();
		expect(replace).not.toHaveBeenCalled();
	});

	it('finishes the running feeding for its original child even if browsing moves while entering time', async () => {
		const store = createHousehold();
		const startTime = new Date(Date.now() - 900_000).toISOString();
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada', {
			breast: 'left',
			profileId: 'ada',
			sessionId: 'ada-active',
			startTime,
			type: 'breast',
		});
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:mika', {
			breast: 'right',
			profileId: 'mika',
			sessionId: 'mika-active',
			startTime,
			type: 'breast',
		});
		renderInRoom(store, <FeedingPage />);
		fireEvent.click(
			await screen.findByRole('button', { name: 'Enter Time Manually' }),
		);
		const dialog = within(await screen.findByRole('dialog'));
		browse('mika');
		expect(dialog.getByText('Ada')).toBeInTheDocument();
		fireEvent.click(dialog.getByRole('button', { name: 'Save for Ada' }));
		await waitFor(() =>
			expect(
				store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'ada-active'),
			).toMatchObject({ profileId: 'ada', type: 'breast' }),
		);
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada')).toBe(false);
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:mika')).toBe(true);
	});

	it('uses each breast for one thing at a time across Feeding and Pumping', async () => {
		const store = createHousehold();
		search = 'view=pumping';
		const { rerender } = renderInRoom(store, <FeedingPage />);
		const changeView = (view: 'feeding' | 'pumping') => {
			search = view === 'pumping' ? 'view=pumping' : '';
			rerender(<FeedingPage />);
		};
		const feed = (side: 'Left' | 'Right') =>
			screen.queryByRole('button', { name: new RegExp(`^${side} Breast`) });
		const pump = (side: 'left' | 'right') =>
			screen.queryByTestId(`start-pump-${side}`);

		// While pumping the left side, only the right one or a bottle can feed.
		fireEvent.click(await screen.findByTestId('start-pump-left'));
		changeView('feeding');
		expect(screen.getByTestId('pump-timer-left')).toBeVisible();
		expect(feed('Left')).toBeNull();
		expect(pump('left')).toBeNull();
		expect(feed('Right')).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Bottle' })).toBeEnabled();

		// Feeding right as well leaves nothing to pump.
		fireEvent.click(feed('Right')!);
		expect(screen.getByTestId('feeding-timer')).toBeVisible();
		expect(pump('right')).toBeNull();

		// The sibling can't have the side Ada is drinking from.
		act(() => {
			store.delRow(TABLE_IDS.ACTIVE_SESSIONS, 'pump:left');
		});
		browse('mika');
		expect(feed('Right')).toBeDisabled();
		expect(feed('Right')).toHaveTextContent('Ada is feeding');
		expect(feed('Left')).toBeEnabled();
		changeView('pumping');
		expect(pump('right')).toBeDisabled();
		expect(pump('left')).toBeEnabled();

		// A timer left behind by a removed child doesn't block a side forever.
		act(() => {
			store.delRow(TABLE_IDS.PROFILES, 'ada');
		});
		expect(pump('right')).toBeEnabled();
		changeView('feeding');
		expect(feed('Right')).toBeEnabled();
	});

	it('preserves a stored cross-owner product in the legacy edit form', async () => {
		const store = createHousehold();
		seedDiaperProducts(store);
		browse('mika');
		const onSave = vi.fn();
		renderInRoom(
			store,
			<DiaperForm
				change={{
					containsStool: false,
					containsUrine: true,
					diaperProductId: 'shared-cloth',
					id: 'existing',
					profileId: 'mika',
					timestamp: new Date().toISOString(),
				}}
				onClose={() => {}}
				onSave={onSave}
				title="Edit Diaper Entry"
			/>,
		);
		expect(screen.getByRole('combobox', { name: 'Product' })).toHaveTextContent(
			'Cotton',
		);
		expect(screen.getByRole('button', { name: 'Log purchase' })).toBeVisible();
		fireEvent.click(screen.getByTestId('save-button'));
		await waitFor(() =>
			expect(onSave).toHaveBeenCalledWith(
				expect.objectContaining({ diaperProductId: 'shared-cloth' }),
			),
		);
	});
});
