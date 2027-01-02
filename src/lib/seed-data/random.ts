/**
 * Small deterministic random generator (mulberry32). The same key always
 * yields the same sequence, so seed data is predictable.
 */
export function createRandom(key: string) {
	let state = 0;
	for (const character of key) {
		state = Math.imul(state ^ character.charCodeAt(0), 0x01_00_01_93);
	}

	const next = () => {
		state = (state + 0x6d_2b_79_f5) | 0;
		let value = Math.imul(state ^ (state >>> 15), state | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
	};

	const int = (min: number, max: number) =>
		min + Math.floor(next() * (max - min + 1));

	return {
		chance: (probability: number) => next() < probability,
		int,
		pick: <T>(items: readonly T[]): T => items[int(0, items.length - 1)],
	};
}

export type Random = ReturnType<typeof createRandom>;
