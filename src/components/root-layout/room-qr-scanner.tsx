'use client';

import { Html5Qrcode } from 'html5-qrcode';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { parseRoomFromScan } from '@/utils/room-invite';

interface RoomQRScannerProps {
	onScan: (roomId: string) => void;
}

type ScannerState =
	| { status: 'idle' | 'starting' | 'stopping' }
	| { camera: Html5Qrcode; status: 'scanning' }
	| { error: string; status: 'startFailed' }
	| { camera: Html5Qrcode; error: string; status: 'stopFailed' };

const CONTAINER_ID = 'qr-reader';

// Frames can arrive before React renders the previous transition.
function createScanner(render: (state: ScannerState) => void) {
	let state: ScannerState = { status: 'idle' };
	function transition(next: ScannerState) {
		state = next;
		render(next);
	}

	async function release(camera: Html5Qrcode) {
		transition({ status: 'stopping' });
		try {
			await camera.stop();
			transition({ status: 'idle' });
		} catch (error) {
			logger.error('Failed to stop camera', error);
			transition({ camera, error: String(error), status: 'stopFailed' });
		}
	}

	function stop() {
		if (state.status === 'starting') {
			// A pending permission prompt cannot be cancelled. Release on startup.
			transition({ status: 'stopping' });
		} else if (state.status === 'scanning' || state.status === 'stopFailed') {
			void release(state.camera);
		}
	}

	const stopping = () => state.status === 'stopping';
	async function start(onScan: RoomQRScannerProps['onScan']) {
		if (state.status !== 'idle' && state.status !== 'startFailed') return;
		transition({ status: 'starting' });
		try {
			const camera = new Html5Qrcode(CONTAINER_ID);
			await camera.start(
				{ facingMode: 'environment' },
				{ fps: 10, qrbox: { height: 250, width: 250 } },
				(text) => {
					if (state.status !== 'scanning' || state.camera !== camera) return;
					const roomId = parseRoomFromScan(text);
					if (roomId) {
						stop();
						onScan(roomId);
					}
				},
				() => {
					/* Frames without a QR code are expected. */
				},
			);
			if (stopping()) await release(camera);
			else transition({ camera, status: 'scanning' });
		} catch (error) {
			transition(
				stopping()
					? { status: 'idle' }
					: { error: String(error), status: 'startFailed' },
			);
		}
	}
	return { start, stop };
}

export function RoomQRScanner({ onScan }: RoomQRScannerProps) {
	const [state, setState] = useState<ScannerState>({ status: 'idle' });
	const [scanner] = useState(() => createScanner(setState));
	const canStart = state.status === 'idle' || state.status === 'startFailed';
	useEffect(() => scanner.stop, [scanner]);

	return (
		<div className="flex flex-col gap-4">
			{canStart ? (
				<Button
					onClick={() => void scanner.start(onScan)}
					type="button"
					variant="outline"
				>
					Start Camera Scanner
				</Button>
			) : (
				<Button
					disabled={state.status === 'stopping'}
					onClick={scanner.stop}
					type="button"
					variant="ghost"
				>
					Stop Scanner
				</Button>
			)}
			{'error' in state && (
				<p className="text-sm text-red-500">{state.error}</p>
			)}
			<div
				className="overflow-hidden rounded-lg bg-slate-100"
				id={CONTAINER_ID}
				style={{ minHeight: canStart ? '0' : '300px' }}
			/>
		</div>
	);
}
