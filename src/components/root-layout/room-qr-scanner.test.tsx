import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { RoomQRScanner } from './room-qr-scanner';

const camera = vi.hoisted(() => ({
	start:
		vi.fn<
			(
				device: unknown,
				settings: unknown,
				decode: (text: string) => void,
			) => Promise<void>
		>(),
	stop: vi.fn<() => Promise<void>>(),
}));
vi.mock('html5-qrcode', () => ({
	Html5Qrcode: class {
		start = camera.start;
		stop = camera.stop;
	},
}));
beforeEach(() => {
	camera.start.mockReset().mockResolvedValue();
	camera.stop.mockReset().mockResolvedValue();
});

it('stops a late camera startup after unmount', async () => {
	const permission = Promise.withResolvers<void>();
	camera.start.mockReturnValueOnce(permission.promise);
	const { unmount } = render(<RoomQRScanner onScan={vi.fn()} />);
	await userEvent.click(screen.getByText('Start Camera Scanner'));
	unmount();
	expect(camera.stop).not.toHaveBeenCalled();
	permission.resolve();
	await waitFor(() => expect(camera.stop).toHaveBeenCalledTimes(1));
});

it('accepts one room per scan and allows retry after denied permission', async () => {
	camera.start.mockRejectedValueOnce(new Error('Denied'));
	const onScan = vi.fn();
	render(<RoomQRScanner onScan={onScan} />);
	await userEvent.click(screen.getByText('Start Camera Scanner'));
	expect(await screen.findByText(/Denied/)).toBeInTheDocument();
	await userEvent.click(screen.getByText('Start Camera Scanner'));
	const decode = camera.start.mock.calls[1][2];
	await act(async () => {
		decode('https://example.com/?room=first');
		decode('second');
	});
	expect(onScan).toHaveBeenCalledExactlyOnceWith('first');
	expect(camera.stop).toHaveBeenCalledTimes(1);
	expect(screen.getByText('Start Camera Scanner')).toBeInTheDocument();
});

it('retries a failed stop without accepting another invite', async () => {
	camera.stop.mockRejectedValueOnce(new Error('Camera busy'));
	const onScan = vi.fn();
	render(<RoomQRScanner onScan={onScan} />);
	await userEvent.click(screen.getByText('Start Camera Scanner'));
	const decode = camera.start.mock.calls[0][2];
	await act(async () => decode('first'));
	expect(await screen.findByText(/Camera busy/)).toBeInTheDocument();
	decode('second');
	await userEvent.click(screen.getByText('Stop Scanner'));
	expect(onScan).toHaveBeenCalledExactlyOnceWith('first');
	expect(camera.stop).toHaveBeenCalledTimes(2);
	expect(screen.getByText('Start Camera Scanner')).toBeInTheDocument();
});
