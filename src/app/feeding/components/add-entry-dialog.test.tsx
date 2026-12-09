import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORE_VALUE_UNIT_SYSTEM } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import AddEntryDialog from './add-entry-dialog';

function renderDialog() {
	const store = createTestStore();
	store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
	const onSaveFeeding = vi.fn();
	const onSavePumping = vi.fn();
	const onClose = vi.fn();

	render(
		<TinyBaseTestWrapper store={store}>
			<AddEntryDialog
				defaultFeedingType="breast"
				nextBreast="right"
				onClose={onClose}
				onSaveFeeding={onSaveFeeding}
				onSavePumping={onSavePumping}
			/>
		</TinyBaseTestWrapper>,
	);

	return { onClose, onSaveFeeding, onSavePumping };
}

describe('AddEntryDialog', () => {
	afterEach(() => {
		cleanup();
	});

	it('adds a feed by default', () => {
		renderDialog();

		expect(screen.getByText('Add Feeding Entry')).toBeInTheDocument();
		expect(screen.getByTestId('left-breast-radio')).toBeInTheDocument();
	});

	it('adds a past pumping session on the suggested side', async () => {
		const { onClose, onSavePumping } = renderDialog();

		fireEvent.click(screen.getByTestId('add-pumping-tab'));
		expect(screen.getByText('Add Pumping Entry')).toBeInTheDocument();

		fireEvent.change(screen.getByLabelText('Duration (minutes)'), {
			target: { value: '20' },
		});
		fireEvent.change(screen.getByTestId('pump-amount'), {
			target: { value: '80' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(onSavePumping).toHaveBeenCalled());
		const session = onSavePumping.mock.calls[0][0];
		expect(session).toMatchObject({ amount: 80, side: 'right' });
		expect(Date.parse(session.endTime) - Date.parse(session.startTime)).toBe(
			20 * 60_000,
		);
		expect(onClose).toHaveBeenCalled();
	});
});
