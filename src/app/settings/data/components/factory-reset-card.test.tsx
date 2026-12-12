import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'tinybase';
import { Provider } from 'tinybase/ui-react';
import { expect, it, vi } from 'vitest';
import { backupAndClearLocalStore } from '@/lib/tinybase-sync/factory-reset';
import { exportStoreAsZip } from '@/utils/data-transfer/export';
import { FactoryResetCard } from './factory-reset-card';

vi.mock('@/lib/tinybase-sync/factory-reset', () => ({
	backupAndClearLocalStore: vi.fn(),
}));
vi.mock('@/utils/data-transfer/export', () => ({ exportStoreAsZip: vi.fn() }));

it('locks confirmation during export and allows retry after a failed backup', async () => {
	const user = userEvent.setup();
	const pending = Promise.withResolvers<void>();
	vi.mocked(exportStoreAsZip).mockReturnValueOnce(pending.promise);
	render(
		<Provider store={createStore()}>
			<FactoryResetCard />
		</Provider>,
	);
	await user.click(screen.getByRole('button', { name: 'Factory Reset' }));
	const input = await screen.findByRole('textbox');
	const confirm = screen.getByRole('button', { name: 'Delete everything' });
	expect(confirm).toBeDisabled();
	await user.type(input, 'delete');
	await user.click(confirm);
	await user.keyboard('{Escape}');
	expect(input).toBeDisabled();
	expect(confirm).toBeDisabled();
	pending.reject(new Error('Export failed'));
	await waitFor(() => expect(confirm).toBeEnabled());
	expect(backupAndClearLocalStore).not.toHaveBeenCalled();
	await user.click(screen.getByRole('button', { name: 'Cancel' }));
	await user.click(screen.getByRole('button', { name: 'Factory Reset' }));
	expect(await screen.findByRole('textbox')).toHaveValue('');
});
