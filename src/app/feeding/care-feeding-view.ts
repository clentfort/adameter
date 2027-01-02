export type CareFeedingView = 'feeding' | 'pumping';

export function getCareFeedingView(
	params: Pick<URLSearchParams, 'get'>,
): CareFeedingView {
	return params.get('view') === 'pumping' ? 'pumping' : 'feeding';
}

export function careFeedingHref(
	view: CareFeedingView,
	currentParams?: { toString(): string },
) {
	const params = new URLSearchParams(currentParams?.toString());
	if (view === 'pumping') params.set('view', 'pumping');
	else params.delete('view');
	const query = params.toString();
	return query ? `/feeding?${query}` : '/feeding';
}
