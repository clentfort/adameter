import type { FeedingSession } from '@/types/feeding';
import { fireEvent, render, screen } from '@testing-library/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createStore } from 'tinybase';
import { Provider } from 'tinybase/ui-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TinybaseIndexesProvider } from '@/contexts/tinybase-indexes-context';
import { useFeedingSession } from '@/hooks/use-feeding-sessions';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import FeedingHistoryList from './feeding-history-list';

vi.mock('@/hooks/use-feeding-sessions', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/hooks/use-feeding-sessions')>()),
	useFeedingSession: vi.fn(),
	useLastBottleContents: () => 'unspecified',
	useRemoveFeedingSession: vi.fn(() => vi.fn()),
	useUpsertFeedingSession: vi.fn(() => vi.fn()),
}));

vi.mock('next/navigation', () => ({
	useRouter: vi.fn(),
	useSearchParams: vi.fn(),
}));

const mockUseFeedingSession = vi.mocked(useFeedingSession);
const mockUseRouter = vi.mocked(useRouter);
const mockUseSearchParams = vi.mocked(useSearchParams);

function createStoreWithSessions(sessions: FeedingSession[]) {
	const store = createStore();
	for (const session of sessions) {
		const row: Record<string, boolean | number | string> = {
			endTime: session.endTime,
			startTime: session.startTime,
			type: session.type,
		};
		if (session.type === 'breast') {
			row.breast = session.breast;
		} else {
			row.contents = session.contents;
		}
		if (session.locationLatitude !== undefined) {
			row.locationLatitude = session.locationLatitude;
		}
		if (session.locationLongitude !== undefined) {
			row.locationLongitude = session.locationLongitude;
		}
		store.setRow(TABLE_IDS.FEEDING_SESSIONS, session.id, row);
	}
	return store;
}

function TestWrapper({
	children,
	sessions,
}: {
	children: React.ReactNode;
	sessions: FeedingSession[];
}) {
	const store = createStoreWithSessions(sessions);
	return (
		<Provider store={store}>
			<TinybaseIndexesProvider>{children}</TinybaseIndexesProvider>
		</Provider>
	);
}

describe('FeedingHistoryList', () => {
	beforeEach(() => {
		mockUseRouter.mockReturnValue({
			push: vi.fn(),
		} as unknown as ReturnType<typeof useRouter>);
		mockUseSearchParams.mockReturnValue(
			new URLSearchParams(
				'from=2023-01-01T00:00:00Z&to=2023-01-01T23:59:59Z',
			) as unknown as ReturnType<typeof useSearchParams>,
		);
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2023-01-01T12:00:00Z'));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should render a feeding session shorter than one hour correctly', () => {
		const durationInSeconds = 25 * 60; // 25 minutes
		const mockSession: FeedingSession = {
			breast: 'left',
			endTime: '2023-01-01T10:25:00Z',
			id: 'test-session-1',
			startTime: '2023-01-01T10:00:00Z',
			type: 'breast',
		};

		mockUseFeedingSession.mockImplementation((id) =>
			id === mockSession.id ? mockSession : undefined,
		);

		render(
			<TestWrapper sessions={[mockSession]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		// Assert duration is formatted correctly by formatDurationAbbreviated
		// formatDurationAbbreviated(1500) -> "25 min"
		expect(screen.getByText('25 min')).toBeInTheDocument();

		// Assert breast side is displayed correctly
		expect(screen.getAllByText('Left Breast').length).toBeGreaterThan(0);
	});

	it('renders a bottle without a duration', () => {
		const bottle: FeedingSession = {
			contents: 'breastMilk',
			endTime: '2023-01-01T10:00:00Z',
			id: 'bottle-1',
			startTime: '2023-01-01T10:00:00Z',
			type: 'bottle',
		};

		mockUseFeedingSession.mockImplementation((id) =>
			id === bottle.id ? bottle : undefined,
		);

		render(
			<TestWrapper sessions={[bottle]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		expect(screen.getByText('Bottle')).toBeInTheDocument();
		expect(screen.getByText('Breast milk')).toBeInTheDocument();
		expect(screen.queryByText('0 min')).toBeNull();
	});

	it('should render a feeding session longer than one hour correctly', () => {
		const durationInSeconds = (1 * 60 + 10) * 60; // 1 hour and 10 minutes
		const mockSessionLong: FeedingSession = {
			breast: 'right',
			endTime: '2023-01-01T13:10:00Z',
			id: 'test-session-2',
			startTime: '2023-01-01T12:00:00Z',
			type: 'breast',
		};

		mockUseFeedingSession.mockImplementation((id) =>
			id === mockSessionLong.id ? mockSessionLong : undefined,
		);

		render(
			<TestWrapper sessions={[mockSessionLong]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		// Assert duration is formatted correctly by formatDurationAbbreviated
		// formatDurationAbbreviated(4200) -> "1 h 10 min"
		expect(screen.getByText('1 h 10 min')).toBeInTheDocument();

		// Assert breast side is displayed correctly
		expect(screen.getAllByText('Right Breast').length).toBeGreaterThan(0);
	});

	it('should handle edit and delete interactions', () => {
		const mockSession: FeedingSession = {
			breast: 'left',
			endTime: '2023-01-01T10:10:00Z',
			id: 'test-session-edit',
			startTime: '2023-01-01T10:00:00Z',
			type: 'breast',
		};

		mockUseFeedingSession.mockImplementation((id) =>
			id === mockSession.id ? mockSession : undefined,
		);

		render(
			<TestWrapper sessions={[mockSession]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		// Open actions menu
		const actionsButton = screen.getByTestId('history-entry-actions');
		fireEvent.click(actionsButton);

		// Click Edit
		const editButton = screen.getByText('Edit');
		fireEvent.click(editButton);

		// Check if Edit form is shown
		expect(screen.getByText('Edit Feeding Session')).toBeInTheDocument();

		// Close Edit form (using Cancel button)
		const cancelEditButton = screen.getByRole('button', { name: /cancel/i });
		fireEvent.click(cancelEditButton);
		expect(screen.queryByText('Edit Feeding Session')).not.toBeInTheDocument();

		// Open actions menu again for delete
		fireEvent.click(actionsButton);

		// Click Delete
		const deleteButton = screen.getByText('Delete');
		fireEvent.click(deleteButton);

		// Check if Delete dialog is shown
		expect(
			screen.getByText(/do you really want to delete this entry\?/i),
		).toBeInTheDocument();

		// Close Delete dialog
		const cancelDeleteButton = screen.getByRole('button', { name: /cancel/i });
		fireEvent.click(cancelDeleteButton);
		expect(
			screen.queryByText(/do you really want to delete this entry\?/i),
		).not.toBeInTheDocument();
	});

	it('should render notes and midnight crossing notice when present', () => {
		const mockSession: FeedingSession = {
			breast: 'left',
			endTime: '2023-01-02T00:30:00Z',
			id: 'test-session-overnight',
			notes: 'Late night feeding session',
			startTime: '2023-01-01T23:30:00Z',
			type: 'breast',
		};

		mockUseFeedingSession.mockImplementation((id) =>
			id === mockSession.id ? mockSession : undefined,
		);

		render(
			<TestWrapper sessions={[mockSession]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		expect(screen.getByText('Late night feeding session')).toBeInTheDocument();
		expect(
			screen.getByText('This session crosses midnight'),
		).toBeInTheDocument();
	});

	it('should render map toggle button and lazy load location map when expanded', () => {
		const mockSession: FeedingSession = {
			breast: 'left',
			endTime: '2023-01-01T10:10:00Z',
			id: 'test-session-location',
			locationLatitude: 52.52,
			locationLongitude: 13.405,
			startTime: '2023-01-01T10:00:00Z',
			type: 'breast',
		};

		mockUseFeedingSession.mockImplementation((id) =>
			id === mockSession.id ? mockSession : undefined,
		);

		render(
			<TestWrapper sessions={[mockSession]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		const toggleBtn = screen.getByTestId('toggle-map-button');
		expect(toggleBtn).toBeInTheDocument();
		expect(screen.queryByTestId('location-map')).not.toBeInTheDocument();

		fireEvent.click(toggleBtn);
		expect(screen.getByTestId('location-map')).toBeInTheDocument();

		fireEvent.click(toggleBtn);
		expect(screen.queryByTestId('location-map')).not.toBeInTheDocument();
	});

	it('should render null when session is undefined for a session id in store', () => {
		const sessionInStore: FeedingSession = {
			breast: 'left',
			endTime: '2023-01-01T10:10:00Z',
			id: 'test-session-missing',
			startTime: '2023-01-01T10:00:00Z',
			type: 'breast',
		};

		mockUseFeedingSession.mockImplementation((id) => undefined);

		render(
			<TestWrapper sessions={[sessionInStore]}>
				<FeedingHistoryList />
			</TestWrapper>,
		);

		expect(
			screen.queryByTestId('feeding-history-entry'),
		).not.toBeInTheDocument();
	});
});
