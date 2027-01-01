import type { DiaperProduct } from '@/types/diaper';
import { describe, expect, it } from 'vitest';
import { getDiaperProductShortlist } from './diaper-product-shortlist';

const now = Date.parse('2026-03-20T12:00:00Z');
const product = (
	id: string,
	extra: Partial<DiaperProduct> = {},
): DiaperProduct => ({ id, isReusable: false, name: id, ...extra });
const products = [
	product('size-1', { profileId: 'b' }),
	product('size-2', { profileId: 'b' }),
	product('size-6', { profileId: 'a' }),
	product('cloth', { isReusable: true, profileId: 'a' }),
	product('old', { archived: true, profileId: 'b' }),
];
const use = (productId: string, profileId: string, day: number) => ({
	productId,
	profileId,
	timestamp: `2026-03-${String(day).padStart(2, '0')}T08:00:00Z`,
});

function ids(list: DiaperProduct[]) {
	return list.map(({ id }) => id);
}

describe('getDiaperProductShortlist', () => {
	it('shortlists only what this child used, keeping the rest of the household one step away', () => {
		const { rest, shortlist } = getDiaperProductShortlist({
			childId: 'b',
			keepIds: [],
			now,
			products,
			uses: [
				use('size-6', 'a', 19),
				use('size-6', 'a', 19),
				use('size-1', 'b', 18),
			],
		});
		expect(ids(shortlist)).toEqual(['size-1']);
		expect(ids(rest)).toEqual(['size-2', 'size-6', 'cloth']);
	});

	it('promotes a newly used size and uses a shared reusable across children', () => {
		const { shortlist } = getDiaperProductShortlist({
			childId: 'b',
			keepIds: [],
			now,
			products,
			uses: [
				use('size-1', 'b', 10),
				use('size-1', 'b', 11),
				use('size-2', 'b', 19),
				use('cloth', 'b', 18),
				use('cloth', 'a', 19),
			],
		});
		expect(ids(shortlist)).toEqual(['size-2', 'cloth', 'size-1']);
	});

	it('starts a child without history from recent household use and keeps a stored archived product', () => {
		const { rest, shortlist } = getDiaperProductShortlist({
			childId: 'new',
			keepIds: ['old'],
			now,
			products,
			uses: [use('cloth', 'a', 19), use('old', 'b', 19)],
		});
		expect(ids(shortlist)).toEqual(['old', 'cloth']);
		expect(ids(rest)).not.toContain('old');
	});

	it('falls back to active inventory when nothing was logged yet', () => {
		const { shortlist } = getDiaperProductShortlist({
			childId: 'b',
			keepIds: [],
			now,
			products,
			uses: [],
		});
		expect(ids(shortlist)).toEqual(['size-1', 'size-2', 'size-6', 'cloth']);
	});
});
