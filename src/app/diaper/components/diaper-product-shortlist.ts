import type { DiaperProduct } from '@/types/diaper';

export interface DiaperProductUse {
	productId: string;
	profileId?: string;
	timestamp: string;
}

const RECENT_DAYS = 7;
export const SHORTLIST_SIZE = 4;

function rankByUse(uses: DiaperProductUse[], now: number) {
	const threshold = now - RECENT_DAYS * 86_400_000;
	const stats = new Map<string, { count: number; lastUsed: number }>();
	for (const use of uses) {
		const time = new Date(use.timestamp).getTime();
		if (Number.isNaN(time)) continue;
		const entry = stats.get(use.productId) ?? { count: 0, lastUsed: 0 };
		if (time >= threshold) entry.count += 1;
		entry.lastUsed = Math.max(entry.lastUsed, time);
		stats.set(use.productId, entry);
	}
	return [...stats.entries()]
		.sort(([, a], [, b]) => b.count - a.count || b.lastUsed - a.lastUsed)
		.map(([id]) => id);
}

/**
 * Orders the household inventory for one child's diaper entry. The shortlist is
 * what this child used recently; a child without history starts from what the
 * household used recently. Everything else active (leftovers, shared reusables,
 * the next size) stays one search or "all products" away, and once logged for
 * the child it joins that child's shortlist.
 */
export function getDiaperProductShortlist({
	childId,
	keepIds,
	now = Date.now(),
	products,
	uses,
}: {
	childId: string | undefined;
	/** The selected and stored products, kept even when archived. */
	keepIds: (string | undefined)[];
	now?: number;
	products: DiaperProduct[];
	uses: DiaperProductUse[];
}) {
	const byId = new Map(products.map((product) => [product.id, product]));
	const isActive = (id: string) => {
		const product = byId.get(id);
		return !!product && !product.archived;
	};
	const childRanked = rankByUse(
		uses.filter((use) => use.profileId === childId),
		now,
	).filter(isActive);
	const ranked =
		childRanked.length > 0
			? childRanked
			: rankByUse(uses, now).filter(isActive);

	const shortlistIds = new Set<string>();
	for (const id of keepIds) {
		if (id && byId.has(id)) shortlistIds.add(id);
	}
	for (const id of ranked) {
		if (shortlistIds.size >= SHORTLIST_SIZE) break;
		shortlistIds.add(id);
	}
	if (shortlistIds.size === 0) {
		for (const product of products) {
			if (shortlistIds.size >= SHORTLIST_SIZE) break;
			if (!product.archived) shortlistIds.add(product.id);
		}
	}

	const shortlist = [...shortlistIds].map((id) => byId.get(id)!);
	const rest = products.filter(
		(product) => !product.archived && !shortlistIds.has(product.id),
	);
	return { rest, shortlist };
}
