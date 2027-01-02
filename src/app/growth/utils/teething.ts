import type { ToothDraft } from '@/types/teething';
import { fbs } from 'fbtee';

export function clearToothEruption(tooth: ToothDraft): ToothDraft {
	return { ...tooth, date: undefined, notes: undefined };
}

/**
 * Returns the human-readable name of a tooth based on its FDI number.
 * FDI numbers for primary teeth are:
 * 51-55 (Upper Right)
 * 61-65 (Upper Left)
 * 71-75 (Lower Left)
 * 81-85 (Lower Right)
 */
export function getToothName(toothId: number): string {
	const quadrant = Math.floor(toothId / 10);
	const position = toothId % 10;

	let quadrantName = '';
	switch (quadrant) {
		case 5:
			quadrantName = fbs('Upper Right', 'Quadrant name');
			break;
		case 6:
			quadrantName = fbs('Upper Left', 'Quadrant name');
			break;
		case 7:
			quadrantName = fbs('Lower Left', 'Quadrant name');
			break;
		case 8:
			quadrantName = fbs('Lower Right', 'Quadrant name');
			break;
	}

	let positionName = '';
	switch (position) {
		case 1:
			positionName = fbs('Central Incisor', 'Tooth position name');
			break;
		case 2:
			positionName = fbs('Lateral Incisor', 'Tooth position name');
			break;
		case 3:
			positionName = fbs('Canine', 'Tooth position name');
			break;
		case 4:
			positionName = fbs('First Molar', 'Tooth position name');
			break;
		case 5:
			positionName = fbs('Second Molar', 'Tooth position name');
			break;
	}

	return `${quadrantName} ${positionName}`;
}
