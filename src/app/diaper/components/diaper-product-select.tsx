import type { ReactNode } from 'react';
import { fbs } from 'fbtee';
import { ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/select';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHiddenDiaperProductIds } from '@/hooks/use-diaper-product-visibility';
import {
	useDiaperProduct,
	useFrecencySortedDiaperProductIds,
} from '@/hooks/use-diaper-products';
import { useUpsertDiaperPurchase } from '@/hooks/use-diaper-purchases';
import { LogPurchaseDialog } from './log-purchase-dialog';

interface DiaperProductSelectItemProps {
	currentProductId: string | undefined;
	isHidden: boolean;
	productId: string;
	selectedProductId: string;
}

function DiaperProductSelectItem({
	currentProductId,
	isHidden,
	productId,
	selectedProductId,
}: DiaperProductSelectItemProps) {
	const product = useDiaperProduct(productId);

	if (!product) {
		return null;
	}

	if (
		(product.archived || isHidden) &&
		product.id !== selectedProductId &&
		product.id !== currentProductId
	) {
		return null;
	}

	return <SelectItem value={product.id}>{product.name}</SelectItem>;
}

export interface DiaperProductSelectProps {
	currentProductId?: string;
	onChange: (id: string) => void;
	value: string;
}

export function DiaperProductSelect({
	currentProductId,
	onChange,
	value,
}: DiaperProductSelectProps): ReactNode {
	const [isLoggingPurchase, setIsLoggingPurchase] = useState(false);
	const upsertPurchase = useUpsertDiaperPurchase();
	const sortedProductIds = useFrecencySortedDiaperProductIds();
	const hiddenProductIds = useHiddenDiaperProductIds();
	const selectedProduct = useDiaperProduct(
		value.length > 0 ? value : undefined,
	);

	return (
		<>
			<div className="space-y-2">
				<Label htmlFor="edit-diaper-product">
					<fbt desc="Label on a select that allows the user to pick a diaper product">
						Product
					</fbt>
				</Label>
				<div className="flex gap-2">
					<div className="flex-1 min-w-0">
						<Select
							onValueChange={(newValue) => {
								onChange(newValue ?? '');
							}}
							value={value}
						>
							<SelectTrigger className="w-full" id="edit-diaper-product">
								<SelectValue
									placeholder={
										<fbt desc="Placeholder text on a select that allows the user to pick a diaper product">
											Select Product
										</fbt>
									}
								>
									{selectedProduct?.name}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{sortedProductIds.map((productId) => (
									<DiaperProductSelectItem
										currentProductId={currentProductId}
										isHidden={hiddenProductIds.has(productId)}
										key={productId}
										productId={productId}
										selectedProductId={value}
									/>
								))}
							</SelectContent>
						</Select>
					</div>
					<Button
						aria-label={fbs(
							'Log purchase',
							'Accessible label for the button that opens the log diaper purchase dialog',
						)}
						onClick={() => setIsLoggingPurchase(true)}
						size="icon"
						type="button"
						variant="outline"
					>
						<ShoppingCart className="h-4 w-4" />
					</Button>
				</div>
			</div>

			{isLoggingPurchase && (
				<LogPurchaseDialog
					initialProductId={value || undefined}
					onClose={() => setIsLoggingPurchase(false)}
					onSave={(purchase) => {
						upsertPurchase(purchase);
						onChange(purchase.diaperProductId);
						setIsLoggingPurchase(false);
					}}
				/>
			)}
		</>
	);
}
