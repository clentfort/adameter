import type { DiaperChange } from '@/types/diaper';

export function hasPottyHit(
	change: Pick<DiaperChange, 'pottyStool' | 'pottyUrine'>,
): boolean {
	return Boolean(change.pottyUrine || change.pottyStool);
}

export function isSavedByPotty(
	change: Pick<
		DiaperChange,
		'containsStool' | 'containsUrine' | 'pottyStool' | 'pottyUrine'
	>,
): boolean {
	return (
		Boolean(change.pottyUrine && !change.containsUrine) ||
		Boolean(change.pottyStool && !change.containsStool)
	);
}
