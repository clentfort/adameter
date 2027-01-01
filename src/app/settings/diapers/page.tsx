'use client';

import type { DiaperProduct } from '@/types/diaper';
import { fbs, fbt } from 'fbtee';
import { Archive, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import DiaperPurchaseForm from '@/components/diaper-purchase-form';
import ProductForm from '@/components/product-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useLanguage } from '@/contexts/i18n-context';
import { Currency, useCurrency } from '@/hooks/use-currency';
import { useDiaperProductVisibility } from '@/hooks/use-diaper-product-visibility';
import {
	useDiaperProduct,
	useRemoveDiaperProduct,
	useSortedDiaperProductIds,
	useUpsertDiaperProduct,
} from '@/hooks/use-diaper-products';
import {
	useDiaperPurchase,
	useDiaperPurchasesSnapshot,
	useRemoveDiaperPurchase,
	useUpsertDiaperPurchase,
} from '@/hooks/use-diaper-purchases';
import { getPurchaseAverages } from '@/utils/diaper-purchase-averages';
import { formatCurrency } from '@/utils/format-currency';
import { SettingsHeader } from '../components/settings-header';
import ChildVisibilityChips from './components/child-visibility-chips';
import DiaperPurchaseList from './components/diaper-purchase-list';

type EditorState =
	| { mode: 'list' }
	| { mode: 'add' }
	| { mode: 'edit'; productId: string }
	| { mode: 'purchases'; productId: string }
	| { mode: 'add-purchase'; productId: string }
	| { mode: 'edit-purchase'; productId: string; purchaseId: string };

const CURRENCY_SYMBOLS: Record<Currency, string> = {
	EUR: '€',
	GBP: '£',
	USD: '$',
};

interface DiaperProductListItemProps {
	currency: Currency;
	onDelete: (productId: string) => void;
	onEdit: (productId: string) => void;
	onShowPurchases: (productId: string) => void;
	onToggleArchived: (product: DiaperProduct) => void;
	productId: string;
	purchaseAverage: number | undefined;
}

function DisposableCost({
	currency,
	purchaseAverage,
}: {
	currency: Currency;
	purchaseAverage: number | undefined;
}) {
	const { locale } = useLanguage();

	if (purchaseAverage === undefined) {
		return (
			<fbt desc="Text shown when no purchases are logged for a disposable diaper product">
				No purchases logged
			</fbt>
		);
	}

	return (
		<fbt desc="Average cost per diaper calculated from purchases, shown in the product list">
			Avg per item:{' '}
			<fbt:param name="average">
				{formatCurrency(purchaseAverage, currency, locale)}
			</fbt:param>
		</fbt>
	);
}

function DiaperProductListItem({
	currency,
	onDelete,
	onEdit,
	onShowPurchases,
	onToggleArchived,
	productId,
	purchaseAverage,
}: DiaperProductListItemProps) {
	const product = useDiaperProduct(productId);

	if (!product) {
		return null;
	}

	return (
		<div
			className={`p-4 bg-card rounded-xl border shadow-sm ${product.archived ? 'opacity-60' : ''}`}
		>
			<div className="flex items-center justify-between">
				<div
					className="flex-grow cursor-pointer"
					onClick={() => onEdit(product.id)}
				>
					<div className="flex items-center gap-2">
						<p className="font-medium">{product.name}</p>
						{product.isReusable && (
							<span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full dark:bg-green-900/30 dark:text-green-400">
								<fbt desc="Badge for reusable diapers">Reusable</fbt>
							</span>
						)}
					</div>
					<p className="text-xs text-muted-foreground">
						{!product.isReusable ? (
							<DisposableCost
								currency={currency}
								purchaseAverage={purchaseAverage}
							/>
						) : product.costPerDiaper !== undefined ? (
							<fbt desc="Cost per diaper display">
								Cost per item:{' '}
								<fbt:param name="currency">
									{CURRENCY_SYMBOLS[currency]}
								</fbt:param>
								<fbt:param name="cost">
									{product.costPerDiaper.toFixed(2)}
								</fbt:param>
							</fbt>
						) : (
							<fbt desc="Text showing no cost is set">No cost set</fbt>
						)}
					</p>
					{product.isReusable && (
						<p className="text-xs text-muted-foreground">
							{typeof product.upfrontCost === 'number' ? (
								<fbt desc="Reusable diaper upfront cost display">
									Upfront cost:{' '}
									<fbt:param name="currency">
										{CURRENCY_SYMBOLS[currency]}
									</fbt:param>
									<fbt:param name="upfrontCost">
										{product.upfrontCost.toFixed(2)}
									</fbt:param>
								</fbt>
							) : (
								<fbt desc="Text showing no upfront cost is set for reusable diapers">
									No upfront cost set
								</fbt>
							)}
						</p>
					)}
				</div>
				<div className="flex items-center gap-2">
					{!product.isReusable && (
						<Button
							aria-label={fbs(
								'Purchases',
								'Accessible label for the button that opens the purchases of a diaper product',
							)}
							onClick={() => onShowPurchases(product.id)}
							size="icon"
							variant="ghost"
						>
							<ShoppingCart className="h-4 w-4 text-muted-foreground" />
						</Button>
					)}
					<Button
						aria-label={
							product.archived
								? fbs(
										'Restore product',
										'Accessible label for the button that restores an archived diaper product',
									)
								: fbs(
										'Archive product',
										'Accessible label for the button that archives a diaper product',
									)
						}
						onClick={() => onToggleArchived(product)}
						size="icon"
						variant="ghost"
					>
						{product.archived ? (
							<Plus className="h-4 w-4" />
						) : (
							<Archive className="h-4 w-4 text-muted-foreground" />
						)}
					</Button>
					<Button
						aria-label={fbs(
							'Delete product',
							'Accessible label for the button that deletes a diaper product',
						)}
						onClick={() => onDelete(product.id)}
						size="icon"
						variant="ghost"
					>
						<Trash2 className="h-4 w-4 text-destructive" />
					</Button>
				</div>
			</div>
			{!product.archived && (
				<ChildVisibilityChips
					productId={product.id}
					productName={product.name}
				/>
			)}
		</div>
	);
}

export default function DiapersSettingsPage() {
	const [currency] = useCurrency();
	const upsertProduct = useUpsertDiaperProduct();
	const removeProduct = useRemoveDiaperProduct();
	const { removeProduct: removeVisibility } = useDiaperProductVisibility();
	const productIds = useSortedDiaperProductIds();
	const purchases = useDiaperPurchasesSnapshot();
	const upsertPurchase = useUpsertDiaperPurchase();
	const removePurchase = useRemoveDiaperPurchase();
	const [editor, setEditor] = useState<EditorState>({ mode: 'list' });
	const [deletingProductId, setDeletingProductId] = useState<string>();
	const closeEditor = () => setEditor({ mode: 'list' });

	const purchaseAverages = useMemo(
		() => getPurchaseAverages(purchases),
		[purchases],
	);

	const editingProduct = useDiaperProduct(
		editor.mode === 'list' || editor.mode === 'add'
			? undefined
			: editor.productId,
	);
	const editingPurchase = useDiaperPurchase(
		editor.mode === 'edit-purchase' ? editor.purchaseId : undefined,
	);

	const removeProductWithPurchases = (productId: string) => {
		for (const purchase of purchases) {
			if (purchase.diaperProductId === productId) removePurchase(purchase.id);
		}
		removeVisibility(productId);
		removeProduct(productId);
	};

	const getTitle = () => {
		if (editor.mode === 'add')
			return fbt('Add Product', 'Title for adding a product');
		if (editor.mode === 'edit')
			return fbt('Edit Product', 'Title for editing a product');
		if (editor.mode === 'purchases')
			return fbt(
				fbt.param('productName', editingProduct?.name ?? '') + ' Purchases',
				'Title for the purchases of a diaper product',
			);
		if (editor.mode === 'add-purchase')
			return fbt('Add Purchase', 'Title for adding a diaper purchase');
		if (editor.mode === 'edit-purchase')
			return fbt('Edit Purchase', 'Title for editing a diaper purchase');
		return fbt('Diaper Products', 'Title for diaper products section');
	};

	const getBackAction = () => {
		if (editor.mode === 'list') return undefined;
		if (editor.mode === 'add-purchase' || editor.mode === 'edit-purchase') {
			const { productId } = editor;
			return () => setEditor({ mode: 'purchases', productId });
		}
		return closeEditor;
	};

	const renderContent = () => {
		switch (editor.mode) {
			case 'add':
			case 'edit':
				return (
					<Card className="w-full">
						<CardContent>
							<ProductForm
								initialData={editingProduct ?? {}}
								onCancel={closeEditor}
								onSave={(data) => {
									upsertProduct(data);
									closeEditor();
								}}
							/>
						</CardContent>
					</Card>
				);
			case 'purchases':
				return (
					<DiaperPurchaseList
						onAdd={() =>
							setEditor({ mode: 'add-purchase', productId: editor.productId })
						}
						onDelete={removePurchase}
						onEdit={(purchaseId) =>
							setEditor({
								mode: 'edit-purchase',
								productId: editor.productId,
								purchaseId,
							})
						}
						productId={editor.productId}
						purchases={purchases}
					/>
				);
			case 'add-purchase':
			case 'edit-purchase': {
				const backToPurchases = () =>
					setEditor({ mode: 'purchases', productId: editor.productId });
				return (
					<Card className="w-full">
						<CardContent>
							<DiaperPurchaseForm
								initialData={editingPurchase}
								onCancel={backToPurchases}
								onSave={(purchase) => {
									upsertPurchase(purchase);
									backToPurchases();
								}}
								productId={editor.productId}
							/>
						</CardContent>
					</Card>
				);
			}
			case 'list':
				return (
					<div className="space-y-4 w-full">
						<Button
							className="w-full h-12 flex items-center gap-2 justify-center"
							onClick={() => setEditor({ mode: 'add' })}
						>
							<Plus className="h-5 w-5" />
							<fbt desc="Button to add a new diaper product">Add Product</fbt>
						</Button>

						<div className="space-y-2">
							{productIds.map((productId) => (
								<DiaperProductListItem
									currency={currency}
									key={productId}
									onDelete={setDeletingProductId}
									onEdit={(id) => setEditor({ mode: 'edit', productId: id })}
									onShowPurchases={(id) =>
										setEditor({ mode: 'purchases', productId: id })
									}
									onToggleArchived={(product) => {
										upsertProduct({
											...product,
											archived: !product.archived,
										});
									}}
									productId={productId}
									purchaseAverage={purchaseAverages.get(productId)}
								/>
							))}
						</div>
					</div>
				);
		}
	};

	return (
		<>
			<SettingsHeader onBack={getBackAction()} title={getTitle()} />
			{renderContent()}
			{deletingProductId && (
				<DeleteEntryDialog
					description={
						<fbt desc="Description for a dialog asking the user to confirm deletion of a diaper product that is shared by all children">
							This deletes the product and its purchases for all children and
							changes past costs. Archive it instead to stop using it. This
							action cannot be undone.
						</fbt>
					}
					entry={deletingProductId}
					onClose={() => setDeletingProductId(undefined)}
					onDelete={removeProductWithPurchases}
				/>
			)}
		</>
	);
}
