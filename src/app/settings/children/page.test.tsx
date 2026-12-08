import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import ChildrenSettingsPage from './page';

vi.mock('next/navigation', () => ({
	useRouter: () => ({ push: vi.fn() }),
}));

describe('ChildrenSettingsPage', () => {
	it('turns feeding off for one child only', () => {
		const store = createTestStore();
		store.setRow(TABLE_IDS.PROFILES, 'ada', {
			name: 'Ada',
			trackDiapers: true,
			trackFeeding: true,
		});
		store.setRow(TABLE_IDS.PROFILES, 'noam', {
			name: 'Noam',
			trackDiapers: true,
			trackFeeding: true,
		});

		render(
			<TinyBaseTestWrapper store={store}>
				<ChildrenSettingsPage />
			</TinyBaseTestWrapper>,
		);

		const [adaFeeding] = screen.getAllByRole('switch', { name: 'Feeding' });
		fireEvent.click(adaFeeding);

		expect(store.getCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding')).toBe(
			false,
		);
		expect(store.getCell(TABLE_IDS.PROFILES, 'ada', 'trackDiapers')).toBe(true);
		expect(store.getCell(TABLE_IDS.PROFILES, 'noam', 'trackFeeding')).toBe(
			true,
		);
	});
});
