'use client';

import type { Recap } from './recap';
import { fbs } from 'fbtee';
import { ArrowRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from 'tinybase/ui-react';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { logger } from '@/lib/logger';
import { getItem, setItem, STORAGE_KEYS } from '@/lib/storage';
import { Art } from './art';
import { getRecap, hasRecap, YEAR } from './recap';
import { Story } from './story';
import styles from './wrapped.module.css';

const start = new Date(YEAR, 11, 31).getTime();
const offerEnd = new Date(YEAR + 1, 0, 8).getTime();
const replayEnd = new Date(YEAR + 2, 0, 1).getTime();

function markOffered() {
	try {
		setItem(STORAGE_KEYS.WRAPPED_OFFER, String(YEAR));
	} catch (error) {
		logger.warn('Unable to remember Wrapped invitation', error);
	}
}

// Keep the deadline even when the installed app stays open over midnight.
function useWindow(end: number) {
	const [active, setActive] = useState(false);
	useEffect(() => {
		let timer: number | undefined;
		function update() {
			const now = Date.now();
			setActive(now >= start && now < end);
			if (now < end) {
				const next = now < start ? start : end;
				timer = window.setTimeout(update, Math.min(next - now, 2_147_483_647));
			}
		}
		update();
		return () => window.clearTimeout(timer);
	}, [end]);
	return active;
}

export function Wrapped({ replay = false }: { replay?: boolean }) {
	const store = useStore()!;
	const active = useWindow(replay ? replayEnd : offerEnd);
	const [visible, setVisible] = useState(false);
	const [recap, setRecap] = useState<Recap | null>(null);
	useEffect(() => {
		if (!active) return;
		function check() {
			if (!replay) {
				try {
					if (getItem(STORAGE_KEYS.WRAPPED_OFFER) === String(YEAR)) return true;
				} catch (error) {
					logger.warn('Unable to check Wrapped invitation', error);
					return true;
				}
			}
			if (!hasRecap(store, replay)) return false;
			if (!replay) markOffered();
			setVisible(true);
			return true;
		}
		if (check()) return;
		// A shared room can still be synchronizing when the layout mounts.
		const listener = store.addTablesListener(() => {
			if (check()) store.delListener(listener);
		});
		return () => {
			store.delListener(listener);
		};
	}, [active, store, replay]);
	if ((!visible || !active) && !recap) return null;
	return (
		<Dialog
			onOpenChange={(open) => {
				if (open) {
					const data = getRecap(store);
					if (!data) {
						setVisible(false);
						return;
					}
					if (replay) markOffered();
					setRecap(data);
				} else {
					setRecap(null);
					if (!replay) setVisible(false);
				}
			}}
			open={!!recap}
		>
			<div className={`${styles.invite} ${replay ? '' : 'mb-4'}`}>
				<DialogTrigger>
					<span className="w-16 shrink-0">
						<Art art="baby" />
					</span>
					<span>
						<strong className="block text-base font-black tracking-tight">
							<fbt desc="Wrapped story and invitation title">
								AdaMeter Wrapped 2026
							</fbt>
						</strong>
						<small className="flex gap-1 items-center font-semibold">
							<fbt desc="Open Wrapped story">Play your year</fbt>{' '}
							<ArrowRight size={16} />
						</small>
					</span>
				</DialogTrigger>
				{!replay && (
					<button
						aria-label={fbs('Dismiss Wrapped', 'Dismiss Wrapped invitation')}
						onClick={() => setVisible(false)}
						type="button"
					>
						<X />
					</button>
				)}
			</div>
			{recap && <Story recap={recap} />}
		</Dialog>
	);
}
