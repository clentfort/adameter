'use client';

import { useSyncExternalStore } from 'react';
import { getItem, setItem, STORAGE_KEYS } from '@/lib/storage';

const CHANGE_EVENT = 'adameter-care-layout-change';

function subscribe(onChange: () => void) {
	function onStorage(event: StorageEvent) {
		if (event.key === STORAGE_KEYS.CARE_LAYOUT || event.key === null)
			onChange();
	}

	window.addEventListener('storage', onStorage);
	window.addEventListener(CHANGE_EVENT, onChange);
	return () => {
		window.removeEventListener('storage', onStorage);
		window.removeEventListener(CHANGE_EVENT, onChange);
	};
}

function isEnabled() {
	return getItem(STORAGE_KEYS.CARE_LAYOUT) === 'true';
}

function setEnabled(enabled: boolean) {
	setItem(STORAGE_KEYS.CARE_LAYOUT, String(enabled));
	window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** An appearance preference for this installation, never a room value. */
export function useCareLayout() {
	return [
		useSyncExternalStore(subscribe, isEnabled, () => false),
		setEnabled,
	] as const;
}
