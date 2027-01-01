'use client';

import type { DiaperPurchase } from '@/types/diaper-purchase';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import DiaperPurchaseForm from '@/components/diaper-purchase-form';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/select';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useHiddenDiaperProductIds } from '@/hooks/use-diaper-product-visibility';
import {
	useDiaperProductsSnapshot,
	useFrecencySortedDiaperProductIds,
} from '@/hooks/use-diaper-products';

interface LogPurchaseDialogProps {
	initialProductId: string | undefined;
	onClose: () => void;
	onSave: (purchase: DiaperPurchase) => void;
}

function ManageProductsLink() {
	return (
		<Link
			className="text-sm text-muted-foreground underline underline-offset-4"
			href="/settings/diapers"
		>
			<fbt desc="Link from the log purchase dialog to the diaper product settings">
				Missing a product? Add or show it in the settings.
			</fbt>
		</Link>
	);
}

export function LogPurchaseDialog({
	initialProductId,
	onClose,
	onSave,
}: LogPurchaseDialogProps) {
	const products = useDiaperProductsSnapshot();
	const sortedProductIds = useFrecencySortedDiaperProductIds();
	const hiddenProductIds = useHiddenDiaperProductIds();

	// Purchases only exist for disposable products.
	const disposableProducts = useMemo(() => {
		const productById = new Map(products.map((p) => [p.id, p]));
		return sortedProductIds
			.map((id) => productById.get(id))
			.filter(
				(product) =>
					product !== undefined &&
					!product.isReusable &&
					!product.archived &&
					!hiddenProductIds.has(product.id),
			)
			.map((product) => product!);
	}, [hiddenProductIds, products, sortedProductIds]);

	const [productId, setProductId] = useState<string | undefined>(() =>
		disposableProducts.some((product) => product.id === initialProductId)
			? initialProductId
			: undefined,
	);
	const selectedProduct = disposableProducts.find(
		(product) => product.id === productId,
	);

	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open={true}>
			<DialogContent className="sm:max-w-[425px]">
				<DialogHeader>
					<DialogTitle>
						<fbt desc="Title for the dialog to log a diaper purchase from the diaper entry form">
							Log Purchase
						</fbt>
					</DialogTitle>
				</DialogHeader>
				{disposableProducts.length === 0 ? (
					<div className="space-y-2 pt-4">
						<p className="text-sm">
							<fbt desc="Shown in the log purchase dialog when there are no disposable diaper products">
								There are no disposable diaper products to choose from.
							</fbt>
						</p>
						<ManageProductsLink />
					</div>
				) : (
					<DiaperPurchaseForm
						onCancel={onClose}
						onSave={onSave}
						productField={
							<div className="space-y-2">
								<Label htmlFor="purchase-product">
									<fbt desc="Label on a select that allows the user to pick a diaper product">
										Product
									</fbt>
								</Label>
								<Select
									onValueChange={(newValue) =>
										setProductId(newValue || undefined)
									}
									value={productId ?? ''}
								>
									<SelectTrigger className="w-full" id="purchase-product">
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
										{disposableProducts.map((product) => (
											<SelectItem key={product.id} value={product.id}>
												{product.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<ManageProductsLink />
							</div>
						}
						productId={productId}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
