import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
	it('turns feeding off for one child only', async () => {
		const user = userEvent.setup();
		const store = createTestStore();
		const child = {
			color: 'bg-red-500',
			dob: '2025-03-01',
			sex: 'girl',
			trackDiapers: true,
			trackFeeding: true,
		};
		store.setRow(TABLE_IDS.PROFILES, 'ada', { ...child, name: 'Ada' });
		store.setRow(TABLE_IDS.PROFILES, 'noam', { ...child, name: 'Noam' });

		render(
			<TinyBaseTestWrapper store={store}>
				<ChildrenSettingsPage />
			</TinyBaseTestWrapper>,
		);

		const [editAda] = screen.getAllByRole('button', { name: 'Edit' });
		await user.click(editAda);
		await user.click(await screen.findByRole('switch', { name: 'Feeding' }));
		await user.click(screen.getByRole('button', { name: 'Save Profile' }));

		expect(store.getCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding')).toBe(
			false,
		);
		expect(store.getCell(TABLE_IDS.PROFILES, 'ada', 'trackDiapers')).toBe(true);
		expect(store.getCell(TABLE_IDS.PROFILES, 'noam', 'trackFeeding')).toBe(
			true,
		);
	});
});
