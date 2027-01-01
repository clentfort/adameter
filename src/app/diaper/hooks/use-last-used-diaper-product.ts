import { useLatestDiaperChangeRecord } from '@/hooks/use-diaper-changes';
import { useHiddenDiaperProductIds } from '@/hooks/use-diaper-product-visibility';

/** The product to preselect, unless it was hidden for the child since. */
export function useLastUsedDiaperProduct() {
	const productId = useLatestDiaperChangeRecord()?.diaperProductId;
	const hiddenProductIds = useHiddenDiaperProductIds();

	return productId && hiddenProductIds.has(productId) ? undefined : productId;
}
