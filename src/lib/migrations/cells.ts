import type { Cell } from 'tinybase';

/** Reads a number cell that older versions or CSV imports stored as text. */
export function readNumber(cell: Cell | undefined): number | undefined {
	if (typeof cell === 'number') return cell;
	if (typeof cell !== 'string' || cell.trim().length === 0) return undefined;
	return Number(cell.trim());
}

export function readTimestamp(cell: Cell | undefined): number | undefined {
	if (typeof cell !== 'string' || cell.length === 0) return undefined;
	const time = Date.parse(cell);
	return Number.isFinite(time) ? time : undefined;
}
