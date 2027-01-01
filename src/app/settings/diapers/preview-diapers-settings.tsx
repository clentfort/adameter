'use client';

import type { MouseEvent } from 'react';
import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { fbs } from 'fbtee';
import { Plus } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore, useTable } from 'tinybase/ui-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { diaperProductSchema } from '@/types/diaper';
import { diaperPurchaseSchema } from '@/types/diaper-purchase';
import { profileSchema } from '@/types/profile';
import { getPurchaseAverages } from '@/utils/diaper-purchase-averages';
import { formatCurrency } from '@/utils/format-currency';
import { SettingsHeader } from '../components/settings-header';
import { ProductEditor, PurchaseEditor } from './components/preview-editors';
import { ProductRow, PurchaseRow } from './components/preview-ledger-rows';
import { readEntities, setProductArchived } from './diaper-settings-data';

type Editor =
	| { mode: 'add-purchase'; ownerId: string | undefined }
	| { mode: 'edit-purchase'; purchase: DiaperPurchase }
	| { mode: 'add-product'; ownerId: string | undefined }
	| { mode: 'edit-product'; product: DiaperProduct };

function editorTitle(editor: Editor) {
	switch (editor.mode) {
		case 'add-purchase':
			return (
				<fbt desc="Title for logging a new diaper purchase">Log purchase</fbt>
			);
		case 'edit-purchase':
			return (
				<fbt desc="Title for editing existing diaper purchase details">
					Edit purchase
				</fbt>
			);
		case 'add-product':
			return (
				<fbt desc="Title for the form to add a diaper product without logging a purchase">
					Add product
				</fbt>
			);
		case 'edit-product':
			return (
				<fbt desc="Title for the form to edit a diaper product">
					Edit product
				</fbt>
			);
	}
}

export default function PreviewDiapersSettings() {
	const store = useStore()!;
	const productsTable = useTable(TABLE_IDS.DIAPER_PRODUCTS, store);
	const purchasesTable = useTable(TABLE_IDS.DIAPER_PURCHASES, store);
	const profilesTable = useTable(TABLE_IDS.PROFILES, store);
	const [selectedProfileId] = useSelectedProfileId();
	const [currency] = useCurrency();
	const { locale } = useLanguage();
	const [editor, setEditor] = useState<Editor>();
	const [status, setStatus] = useState('');
	const opener = useRef<HTMLButtonElement>(null);
	const addPurchaseButton = useRef<HTMLButtonElement>(null);
	const addProductButton = useRef<HTMLButtonElement>(null);
	const archiveSummary = useRef<HTMLElement>(null);
	const restoreFocus = useRef<'add' | 'archive'>(undefined);

	const products = useMemo(
		() =>
			readEntities(diaperProductSchema, productsTable).sort((a, b) =>
				a.name.localeCompare(b.name, locale.replace('_', '-')),
			),
		[productsTable, locale],
	);
	const purchases = useMemo(
		() =>
			readEntities(diaperPurchaseSchema, purchasesTable).sort((a, b) =>
				b.purchaseDate.localeCompare(a.purchaseDate),
			),
		[purchasesTable],
	);
	const profiles = useMemo(
		() => readEntities(profileSchema, profilesTable),
		[profilesTable],
	);
	const averages = useMemo(() => getPurchaseAverages(purchases), [purchases]);
	const productsById = useMemo(
		() => new Map(products.map((product) => [product.id, product])),
		[products],
	);
	const dateFormat = useMemo(
		() =>
			new Intl.DateTimeFormat(locale.replace('_', '-'), {
				dateStyle: 'medium',
			}),
		[locale],
	);
	const defaultOwnerId =
		profiles.find(({ id }) => id === selectedProfileId)?.id ?? profiles[0]?.id;

	useLayoutEffect(() => {
		if (restoreFocus.current) {
			const target =
				restoreFocus.current === 'archive'
					? archiveSummary.current
					: addProductButton.current;
			target?.focus();
			restoreFocus.current = undefined;
		}
	}, [products]);

	function money(amount: number) {
		return formatCurrency(amount, currency, locale);
	}

	function ownerName(id: string | undefined) {
		if (!id)
			return fbs(
				'No profile',
				'Owner label for an older diaper record without a profile',
			);
		const profile = profiles.find((profile) => profile.id === id);
		return (
			profile?.name?.trim() ||
			(profile
				? fbs('Unnamed profile', 'Owner label for a profile without a name')
				: fbs(
						'Unavailable profile',
						'Owner label when the profile of a diaper record is unavailable',
					))
		);
	}

	function openEditor(event: MouseEvent<HTMLButtonElement>, value: Editor) {
		opener.current = event.currentTarget;
		setStatus('');
		setEditor(value);
	}

	function closeEditor() {
		setEditor(undefined);
	}

	function toggleArchived(product: DiaperProduct) {
		const archived = !product.archived;
		restoreFocus.current = archived ? 'archive' : 'add';
		if (setProductArchived(store, product, archived)) {
			setStatus(
				archived
					? fbs(
							'Product archived. Purchases and diaper changes were kept.',
							'Status after archiving a diaper product',
						)
					: fbs('Product restored.', 'Status after restoring a diaper product'),
			);
		} else {
			restoreFocus.current = undefined;
			setStatus(
				fbs(
					'This product is no longer available.',
					'Error when trying to archive a product that was removed',
				),
			);
		}
	}

	function renderProduct(product: DiaperProduct) {
		return (
			<ProductRow
				average={averages.get(product.id)}
				key={product.id}
				money={money}
				onEdit={(event) => openEditor(event, { mode: 'edit-product', product })}
				onToggleArchived={() => toggleArchived(product)}
				owner={ownerName(product.profileId)}
				product={product}
			/>
		);
	}

	const activeProducts = products.filter((product) => !product.archived);
	const archivedProducts = products.filter((product) => product.archived);

	return (
		<>
			<SettingsHeader
				title={
					<fbt desc="Heading of the diaper purchase and product settings page">
						Diaper supplies
					</fbt>
				}
			/>
			<div className="w-full space-y-8 pb-6">
				<section
					aria-labelledby="diaper-settings-purchases"
					className="space-y-3"
				>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="text-lg font-medium" id="diaper-settings-purchases">
							<fbt desc="Heading for the household diaper purchases list">
								Purchases
							</fbt>
						</h2>
						<Button
							className="h-11"
							onClick={(event) =>
								openEditor(event, {
									mode: 'add-purchase',
									ownerId: defaultOwnerId,
								})
							}
							ref={addPurchaseButton}
						>
							<Plus aria-hidden="true" />
							<fbt desc="Primary button to enter a purchase of disposable diapers">
								Log purchase
							</fbt>
						</Button>
					</div>
					{purchases.length === 0 ? (
						<p className="border-t pt-3 text-sm text-muted-foreground">
							<fbt desc="Empty state on the diaper purchases page">
								Log a purchase to see what you pay per diaper.
							</fbt>
						</p>
					) : (
						<ul className="divide-y border-y">
							{purchases.map((purchase) => (
								<PurchaseRow
									dateFormat={dateFormat}
									key={purchase.id}
									money={money}
									onEdit={(event) =>
										openEditor(event, { mode: 'edit-purchase', purchase })
									}
									owner={ownerName(purchase.profileId)}
									product={productsById.get(purchase.diaperProductId)}
									purchase={purchase}
								/>
							))}
						</ul>
					)}
				</section>
				<section
					aria-labelledby="diaper-settings-products"
					className="space-y-3"
				>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="text-lg font-medium" id="diaper-settings-products">
							<fbt desc="Heading for the diaper product settings list">
								Products
							</fbt>
						</h2>
						<Button
							className="h-11"
							onClick={(event) =>
								openEditor(event, {
									mode: 'add-product',
									ownerId: defaultOwnerId,
								})
							}
							ref={addProductButton}
							variant="outline"
						>
							<fbt desc="Secondary button to add a diaper product without logging a purchase">
								Add product
							</fbt>
						</Button>
					</div>
					{activeProducts.length === 0 ? (
						<p className="border-t pt-3 text-sm text-muted-foreground">
							<fbt desc="Empty state when there are no active products to manage">
								Add a reusable diaper to track its costs, or create a disposable
								product while logging a purchase.
							</fbt>
						</p>
					) : (
						<ul className="divide-y border-y">
							{activeProducts.map(renderProduct)}
						</ul>
					)}
					{archivedProducts.length > 0 && (
						<details>
							<summary
								className="min-h-11 cursor-pointer rounded-sm py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
								ref={archiveSummary}
							>
								<fbt desc="Expandable section label for archived diaper products">
									Archived products
								</fbt>
							</summary>
							<ul className="divide-y border-y">
								{archivedProducts.map(renderProduct)}
							</ul>
						</details>
					)}
					<p
						className="text-sm text-muted-foreground empty:sr-only"
						role="status"
					>
						{status}
					</p>
				</section>
			</div>
			<Dialog
				onOpenChange={(open) => {
					if (!open) closeEditor();
				}}
				open={Boolean(editor)}
			>
				{editor && (
					<DialogContent
						className="block max-h-[calc(100dvh-2rem)] overflow-y-auto [&_input:not([type=hidden])]:min-h-11 [&_button:not([role=switch])]:min-h-11 [&_label[for=product-reusable]]:min-h-11 [&_textarea]:min-h-11"
						finalFocus={() =>
							opener.current?.isConnected
								? opener.current
								: addPurchaseButton.current
						}
						showCloseButton={false}
					>
						<DialogTitle className="mb-3 text-lg leading-tight">
							{editorTitle(editor)}
						</DialogTitle>
						{editor.mode === 'add-purchase' ||
						editor.mode === 'edit-purchase' ? (
							<PurchaseEditor
								initial={
									editor.mode === 'edit-purchase' ? editor.purchase : undefined
								}
								onClose={closeEditor}
								ownerName={ownerName}
								products={products}
								profiles={profiles}
								selectedOwnerId={
									editor.mode === 'add-purchase' ? editor.ownerId : undefined
								}
								store={store}
							/>
						) : (
							<ProductEditor
								initial={
									editor.mode === 'edit-product' ? editor.product : undefined
								}
								onClose={closeEditor}
								ownerName={ownerName}
								profiles={profiles}
								selectedOwnerId={
									editor.mode === 'add-product' ? editor.ownerId : undefined
								}
								store={store}
							/>
						)}
					</DialogContent>
				)}
			</Dialog>
		</>
	);
}
