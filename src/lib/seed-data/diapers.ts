import type { Row, Table } from 'tinybase';
import type { SeedChild } from './children';
import type { Random } from './random';
import { PRODUCT_COLORS } from '@/constants/colors';
import { BABY, OLDER_CHILD, TODDLER } from './children';
import { createRandom } from './random';
import {
	atMinute,
	localDate,
	MINUTES_PER_DAY,
	randomLocation,
	spreadOverDay,
} from './time';

interface SeedProduct {
	child: SeedChild;
	id: string;
	name: string;
	/** Disposables are bought in packs, as the stock runs out. */
	pack?: { price: number; size: number };
	row?: Row;
}

const product = (
	child: SeedChild,
	key: string,
	name: string,
	rest: Pick<SeedProduct, 'pack' | 'row'>,
): SeedProduct => ({ child, id: `seed-product-${key}`, name, ...rest });

const PRODUCTS = {
	babySize1: product(BABY, 'baby-1', 'Windeln Gr. 1', {
		pack: { price: 8.95, size: 56 },
		row: { archived: true },
	}),
	babySize2: product(BABY, 'baby-2', 'Windeln Gr. 2', {
		pack: { price: 9.45, size: 48 },
		row: { notes: 'Laufen bei Lotta nachts nicht aus' },
	}),
	olderPants: product(OLDER_CHILD, 'older-pants', 'Höschenwindeln Gr. 5', {
		pack: { price: 11.95, size: 38 },
		row: { archived: true },
	}),
	olderSize1: product(OLDER_CHILD, 'older-1', 'Windeln Gr. 1', {
		pack: { price: 27.9, size: 168 },
		row: { archived: true },
	}),
	olderSize4: product(OLDER_CHILD, 'older-4', 'Windeln Gr. 4', {
		pack: { price: 39.9, size: 160 },
		row: { archived: true },
	}),
	toddlerCloth: product(TODDLER, 'toddler-cloth', 'Stoffwindeln', {
		row: { costPerDiaper: 0.12, isReusable: true, upfrontCost: 420 },
	}),
	toddlerNight: product(TODDLER, 'toddler-night', 'Nachtwindel Gr. 5', {
		pack: { price: 10.95, size: 40 },
	}),
	toddlerSize1: product(TODDLER, 'toddler-1', 'Windeln Gr. 1', {
		pack: { price: 8.45, size: 56 },
		row: { archived: true },
	}),
};

const NOTES = [
	'Viel',
	'Wunder Po, Creme aufgetragen',
	'Beim Wickeln weitergepinkelt 😅',
	'Kompletter Bodywechsel',
	'Nur ein bisschen',
	'Hat sich ganz ruhig wickeln lassen',
];

/** Age range with diapers, changes per day and share that uses the potty. */
const PHASES: Record<string, [number, number, number, number, number][]> = {
	// [from age, to age, min per day, max per day, potty share]
	[BABY.id]: [[0, Infinity, 6, 10, 0]],
	// Logged less diligently as time went on.
	[OLDER_CHILD.id]: [
		[0, 60, 6, 8, 0],
		[60, 365, 2, 4, 0],
		[365, 750, 1, 2, 0.1],
		[750, 900, 1, 2, 0.6],
		[900, 1000, 0, 1, 0.9],
	],
	[TODDLER.id]: [
		[0, 60, 7, 10, 0],
		[60, 365, 5, 7, 0],
		[365, 480, 4, 6, 0.08],
		[480, Infinity, 3, 6, 0.3],
	],
};

function chooseProduct(
	child: SeedChild,
	age: number,
	isNight: boolean,
): SeedProduct {
	if (child === BABY) {
		return age < 40 ? PRODUCTS.babySize1 : PRODUCTS.babySize2;
	}
	if (child === OLDER_CHILD) {
		if (age < 90) return PRODUCTS.olderSize1;
		return age < 730 ? PRODUCTS.olderSize4 : PRODUCTS.olderPants;
	}
	if (age < 90) return PRODUCTS.toddlerSize1;
	return isNight ? PRODUCTS.toddlerNight : PRODUCTS.toddlerCloth;
}

function contents(random: Random, usesPotty: boolean): Row {
	const containsStool = random.chance(0.22);
	const containsUrine = !containsStool || random.chance(0.75);
	if (!usesPotty) {
		return {
			containsStool,
			containsUrine,
			pottyStool: false,
			pottyUrine: false,
		};
	}
	// Potty: usually the diaper stays dry, sometimes it is already wet.
	const alsoWet = random.chance(0.2);
	return {
		containsStool: false,
		containsUrine: alsoWet,
		pottyStool: containsStool,
		pottyUrine: containsUrine,
	};
}

export function buildDiaperTables(now: Date) {
	const diaperChanges: Table = {};
	const diaperPurchases: Table = {};
	const diaperProducts: Table = Object.fromEntries(
		Object.values(PRODUCTS).map(({ child, id, name, row }, index) => [
			id,
			{
				color: PRODUCT_COLORS[index % PRODUCT_COLORS.length],
				isReusable: false,
				name,
				profileId: child.id,
				...row,
			},
		]),
	);
	const stock = new Map<SeedProduct, number>();
	const packs = new Map<SeedProduct, number>();

	function useFromStock(used: SeedProduct, daysAgo: number) {
		if (!used.pack) return;
		let remaining = stock.get(used) ?? 0;
		if (remaining === 0) {
			const number = (packs.get(used) ?? 0) + 1;
			const random = createRandom(`purchase:${used.id}:${number}`);
			packs.set(used, number);
			remaining = used.pack.size;
			diaperPurchases[`seed-purchase-${used.id}-${number}`] = {
				diaperCount: used.pack.size,
				diaperProductId: used.id,
				profileId: used.child.id,
				purchaseDate: localDate(now, daysAgo),
				totalPrice: (used.pack.price * 100 + random.int(-80, 120)) / 100,
				// The very first pack was only entered as a rough price.
				...(used === PRODUCTS.olderSize1 && number === 1
					? { isEstimated: true, notes: 'Preis geschätzt' }
					: {}),
			};
		}
		stock.set(used, remaining - 1);
	}

	for (const child of [OLDER_CHILD, TODDLER, BABY]) {
		for (let daysAgo = child.ageInDays; daysAgo >= 0; daysAgo--) {
			const age = child.ageInDays - daysAgo;
			const phase = PHASES[child.id].find(
				([from, to]) => age >= from && age < to,
			);
			if (!phase) continue;

			const [, , min, max, pottyShare] = phase;
			const random = createRandom(`diapers:${child.id}:${daysAgo}`);
			const isNewborn = age < 90;
			const times = spreadOverDay(
				random,
				random.int(min, max),
				isNewborn ? 0 : 6 * 60 + 30,
				isNewborn ? MINUTES_PER_DAY : 21 * 60,
			);

			times.forEach((minute, index) => {
				const date = atMinute(now, daysAgo, minute);
				const usesPotty = random.chance(pottyShare);
				const used = chooseProduct(child, age, minute > 18 * 60 + 30);
				const row: Row = {
					...contents(random, usesPotty),
					profileId: child.id,
					timestamp: date.toISOString(),
				};
				// Potty-only uses have no diaper.
				if (row.containsUrine || row.containsStool) {
					row.diaperProductId = used.id;
				}
				if (random.chance(0.04) && !usesPotty) row.leakage = true;
				if (random.chance(0.015)) row.temperature = random.int(365, 388) / 10;
				if (random.chance(0.1)) row.notes = random.pick(NOTES);
				if (random.chance(0.08)) Object.assign(row, randomLocation(random));

				if (date > now) return;
				if (row.diaperProductId) useFromStock(used, daysAgo);
				diaperChanges[`seed-diaper-${child.id}-${daysAgo}-${index}`] = row;
			});
		}
	}

	return { diaperChanges, diaperProducts, diaperPurchases };
}
