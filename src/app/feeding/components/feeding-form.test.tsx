import type { FeedingSession } from '@/types/feeding';
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	STORE_VALUE_LOCATION_TRACKING,
	STORE_VALUE_UNIT_SYSTEM,
} from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import FeedingForm from './feeding-form';

describe('FeedingForm', () => {
	const mockOnSave = vi.fn();
	const mockOnClose = vi.fn();

	const baseProps = {
		onClose: mockOnClose,
		onSave: mockOnSave,
		title: 'Edit Feeding',
	};

	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		cleanup();
	});

	it('renders with initial data and calls onSave when submitted', async () => {
		const initialFeeding: FeedingSession = {
			breast: 'left',
			endTime: '2023-10-27T10:10:00.000Z',
			id: '1',
			startTime: '2023-10-27T10:00:00.000Z',
			type: 'breast',
		};

		render(<FeedingForm {...baseProps} feeding={initialFeeding} />);

		// Check if initial values are set
		expect(screen.getByLabelText(/minutes/i)).toHaveValue(10);

		// Find the save button and click it
		const saveButton = screen.getByTestId('save-button');
		fireEvent.click(saveButton);

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedSession = mockOnSave.mock.calls[0][0];
		expect(savedSession.breast).toBe('left');
		expect(getFeedingDurationInSeconds(savedSession)).toBe(600);
		expect(savedSession.id).toBe('1');
	});

	it('renders without initial data and allows saving new session', async () => {
		render(<FeedingForm {...baseProps} />);

		// Default should be left breast
		expect(screen.getByLabelText(/minutes/i)).toHaveValue(null);

		fireEvent.click(screen.getByTestId('right-breast-radio'));
		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '15' },
		});

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedSession = mockOnSave.mock.calls[0][0];
		expect(savedSession.breast).toBe('right');
		expect(getFeedingDurationInSeconds(savedSession)).toBe(900);
	});

	it('does not call onSave if duration is negative', async () => {
		render(<FeedingForm {...baseProps} />);

		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '-5' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await act(async () => {});
		expect(mockOnSave).not.toHaveBeenCalled();
	});

	it('saves a feeding without a duration', async () => {
		render(<FeedingForm {...baseProps} />);

		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '0' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedSession = mockOnSave.mock.calls[0][0];
		expect(savedSession.type).toBe('breast');
		expect(savedSession.endTime).toBe(savedSession.startTime);
	});

	it('keeps a bottle a bottle when editing it', async () => {
		const bottle: FeedingSession = {
			contents: 'formula',
			endTime: '2023-10-27T10:00:00.000Z',
			id: 'bottle-1',
			startTime: '2023-10-27T10:00:00.000Z',
			type: 'bottle',
		};

		render(<FeedingForm {...baseProps} feeding={bottle} />);

		expect(screen.queryByTestId('left-breast-radio')).toBeNull();
		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '5' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		expect(mockOnSave.mock.calls[0][0]).toEqual({
			contents: 'formula',
			endTime: '2023-10-27T10:05:00.000Z',
			id: 'bottle-1',
			startTime: '2023-10-27T10:00:00.000Z',
			type: 'bottle',
		});
	});

	it('adds a bottle with its contents and amount', async () => {
		const store = createTestStore();
		store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
		render(
			<TinyBaseTestWrapper store={store}>
				<FeedingForm {...baseProps} />
			</TinyBaseTestWrapper>,
		);

		fireEvent.click(screen.getByTestId('bottle-radio'));
		fireEvent.click(screen.getByTestId('formula-radio'));
		fireEvent.change(screen.getByLabelText(/amount/i), {
			target: { value: '120' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		expect(mockOnSave.mock.calls[0][0]).toMatchObject({
			amount: 120, // ml
			contents: 'formula',
			type: 'bottle',
		});
	});

	it('does not offer a bottle when editing a breastfeed', () => {
		render(
			<FeedingForm
				{...baseProps}
				feeding={{
					breast: 'left',
					endTime: '2023-10-27T10:10:00.000Z',
					id: '1',
					startTime: '2023-10-27T10:00:00.000Z',
					type: 'breast',
				}}
			/>,
		);

		expect(screen.queryByTestId('bottle-radio')).toBeNull();
	});

	it('automatically fetches location when adding a new feeding session within 15 mins', async () => {
		const store = createTestStore();
		const mockGetCurrentPosition = vi.fn((success) => {
			success({
				coords: {
					latitude: 48.8566,
					longitude: 2.3522,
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
				<FeedingForm {...baseProps} />
			</TinyBaseTestWrapper>,
		);

		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '15' },
		});

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedSession = mockOnSave.mock.calls[0][0];
		expect(mockGetCurrentPosition).toHaveBeenCalled();
		expect(savedSession.locationLatitude).toBe(48.8566);
		expect(savedSession.locationLongitude).toBe(2.3522);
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
				<FeedingForm {...baseProps} />
			</TinyBaseTestWrapper>,
		);

		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '10' },
		});

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		expect(store.getValue(STORE_VALUE_LOCATION_TRACKING)).toBe(false);
	});

	it('preserves existing location when editing a feeding session without fetching location', async () => {
		const mockGetCurrentPosition = vi.fn();
		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: mockGetCurrentPosition,
			},
		});

		const initialFeeding: FeedingSession = {
			breast: 'left',
			endTime: '2023-10-27T10:10:00.000Z',
			id: '1',
			locationLatitude: 12.345,
			locationLongitude: 67.89,
			startTime: '2023-10-27T10:00:00.000Z',
			type: 'breast',
		};

		render(<FeedingForm {...baseProps} feeding={initialFeeding} />);

		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
		const savedSession = mockOnSave.mock.calls[0][0];
		expect(mockGetCurrentPosition).not.toHaveBeenCalled();
		expect(savedSession.locationLatitude).toBe(12.345);
		expect(savedSession.locationLongitude).toBe(67.89);
	});
});
