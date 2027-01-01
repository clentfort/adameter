'use client';

import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { cn } from 'cn';
import { fbs } from 'fbtee';
import { ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useStore, useTable } from 'tinybase/ui-react';
import care from '@/components/care/care.module.css';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { getItem, setItem, STORAGE_KEYS } from '@/lib/storage';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { diaperProductSchema } from '@/types/diaper';
import { diaperPurchaseSchema } from '@/types/diaper-purchase';
import { getPurchaseAverages } from '@/utils/diaper-purchase-averages';
import { formatCurrency } from '@/utils/format-currency';
import { SettingsHeader } from '../components/settings-header';
import { ProductEditor, PurchaseEditor } from './components/preview-editors';
import { ProductRow, PurchaseRow } from './components/preview-ledger-rows';
import {
	deletePurchase,
	deleteUnusedProduct,
	looksLikeSameProduct,
	mergeProducts,
	readEntities,
	setProductArchived,
} from './diaper-settings-data';

type Editor =
	| { kind: 'product'; product?: DiaperProduct }
	| { kind: 'purchase'; purchase?: DiaperPurchase };

const RECENT_PURCHASES = 5;

function pairKey(a: DiaperProduct, b: DiaperProduct) {
	return [a.id, b.id].sort().join('|');
}

function readSeparatePairs(): string[] {
	try {
		const value: unknown = JSON.parse(
			getItem(STORAGE_KEYS.SEPARATE_PRODUCTS) ?? '[]',
		);
		return Array.isArray(value)
			? value.filter((pair) => typeof pair === 'string')
			: [];
	} catch {
		return [];
	}
}

function notify(message: string, undo?: () => void) {
	toast(
		message,
		undo && {
			action: {
				label: String(fbs('Undo', 'Button to undo the last change')),
				onClick: undo,
			},
		},
	);
}

/** The household's diapers: what was bought, and what there is to use. */
export default function PreviewDiapersSettings() {
	const store = useStore()!;
	const productsTable = useTable(TABLE_IDS.DIAPER_PRODUCTS, store);
	const purchasesTable = useTable(TABLE_IDS.DIAPER_PURCHASES, store);
	const changesTable = useTable(TABLE_IDS.DIAPER_CHANGES, store);
	const profilesTable = useTable(TABLE_IDS.PROFILES, store);
	const [selectedProfileId] = useSelectedProfileId();
	const [currency] = useCurrency();
	const { locale } = useLanguage();
	const [editor, setEditor] = useState<Editor>();
	const [showAllPurchases, setShowAllPurchases] = useState(false);
	const [separatePairs, setSeparatePairs] = useState(readSeparatePairs);
	const closeEditor = () => setEditor(undefined);
	const tag = locale.replace('_', '-');

	const products = useMemo(
		() =>
			readEntities(diaperProductSchema, productsTable).sort((a, b) =>
				a.name.localeCompare(b.name, tag),
			),
		[productsTable, tag],
	);
	const purchases = useMemo(
		() =>
			readEntities(diaperPurchaseSchema, purchasesTable).sort((a, b) =>
				b.purchaseDate.localeCompare(a.purchaseDate),
			),
		[purchasesTable],
	);
	const averages = useMemo(() => getPurchaseAverages(purchases), [purchases]);
	const productsById = useMemo(
		() => new Map(products.map((product) => [product.id, product])),
		[products],
	);
	// How often each product is referred to, by purchases and diaper changes.
	const references = useMemo(() => {
		const counts = new Map<string, number>();
		for (const { diaperProductId: id } of [
			...Object.values(purchasesTable),
			...Object.values(changesTable),
		]) {
			if (typeof id === 'string') counts.set(id, (counts.get(id) ?? 0) + 1);
		}
		return counts;
	}, [changesTable, purchasesTable]);
	const activeProducts = products.filter((product) => !product.archived);
	const archivedProducts = products.filter((product) => product.archived);

	const lookalike = useMemo(() => {
		const active = products.filter((product) => !product.archived);
		for (const [index, a] of active.entries()) {
			const b = active
				.slice(index + 1)
				.find(
					(other) =>
						looksLikeSameProduct(a, other) &&
						!separatePairs.includes(pairKey(a, other)),
				);
			if (!b) continue;
			const isBFamiliar =
				(references.get(b.id) ?? 0) > (references.get(a.id) ?? 0);
			return isBFamiliar ? { keep: b, remove: a } : { keep: a, remove: b };
		}
		return undefined;
	}, [products, references, separatePairs]);

	// Compatibility metadata for new records only; the preview never shows it.
	const profileIds = Object.keys(profilesTable);
	const compatibilityProfileId =
		selectedProfileId && profileIds.includes(selectedProfileId)
			? selectedProfileId
			: profileIds[0];

	const dateFormat = useMemo(
		() => new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }),
		[tag],
	);
	const money = (amount: number) => formatCurrency(amount, currency, locale);
	const latestPurchase = (productId: string) =>
		purchases.find((purchase) => purchase.diaperProductId === productId);
	const lastPurchase = (productId: string) => {
		const value = latestPurchase(productId)?.purchaseDate;
		if (!value) return undefined;
		const date = new Date(`${value}T12:00:00`);
		return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
	};
	const gone = () =>
		notify(
			String(
				fbs(
					'This product is no longer available.',
					'Error when trying to archive a product that was removed',
				),
			),
		);

	function merge(remove: DiaperProduct, keep: DiaperProduct) {
		const undo = mergeProducts(store, remove.id, keep.id);
		closeEditor();
		if (!undo) {
			gone();
			return;
		}
		notify(
			String(
				fbs(
					'Everything is under ' + fbs.param('product', keep.name) + ' now.',
					'Confirmation after merging two entries of the same diaper product',
				),
			),
			undo,
		);
	}

	function keepSeparate(a: DiaperProduct, b: DiaperProduct) {
		const next = [...separatePairs, pairKey(a, b)];
		setItem(STORAGE_KEYS.SEPARATE_PRODUCTS, JSON.stringify(next));
		setSeparatePairs(next);
	}

	function toggleArchived(product: DiaperProduct) {
		const archived = !product.archived;
		closeEditor();
		if (!setProductArchived(store, product, archived)) {
			gone();
			return;
		}
		notify(
			String(
				archived
					? fbs(
							'Product archived. Purchases and diaper changes were kept.',
							'Status after archiving a diaper product',
						)
					: fbs('Product restored.', 'Status after restoring a diaper product'),
			),
			() => setProductArchived(store, product, !archived),
		);
	}

	function removeProduct(product: DiaperProduct) {
		const undo = deleteUnusedProduct(store, product.id);
		closeEditor();
		if (!undo) {
			gone();
			return;
		}
		notify(
			String(
				fbs('Product deleted.', 'Status after deleting an unused product'),
			),
			undo,
		);
	}

	function removePurchase(purchase: DiaperPurchase) {
		const row = store.getRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id);
		closeEditor();
		if (!deletePurchase(store, purchase)) return;
		notify(
			String(fbs('Purchase deleted.', 'Status after deleting a purchase')),
			() => store.setRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id, row),
		);
	}

	const renderProduct = (product: DiaperProduct) => (
		<ProductRow
			average={averages.get(product.id)}
			key={product.id}
			money={money}
			onEdit={() => setEditor({ kind: 'product', product })}
			product={product}
		/>
	);
	const shownPurchases = showAllPurchases
		? purchases
		: purchases.slice(0, RECENT_PURCHASES);
	const listClass = cn(
		care.surface,
		'divide-y divide-(--care-line) overflow-hidden',
	);

	return (
		<>
			<SettingsHeader
				title={
					<fbt desc="Heading of the diaper purchase and product settings page">
						Diaper supplies
					</fbt>
				}
			/>
			<div className="w-full space-y-7 pb-6">
				<button
					className={cn(
						care.action,
						'min-h-14! flex-row! gap-2! bg-(--care-money)! text-(--care-page)!',
					)}
					onClick={() => setEditor({ kind: 'purchase' })}
					type="button"
				>
					<Plus aria-hidden="true" className="size-5" />
					<fbt desc="Primary button to enter a purchase of disposable diapers">
						Log purchase
					</fbt>
				</button>

				{lookalike && (
					<section
						aria-labelledby="diaper-lookalike"
						className={cn(care.surface, 'space-y-3 p-4')}
					>
						<p className="leading-snug" id="diaper-lookalike">
							{lookalike.keep.name === lookalike.remove.name ? (
								<fbt desc="Question about a diaper product that was entered twice with the same name">
									<fbt:param name="product">
										<b>{lookalike.keep.name}</b>
									</fbt:param>{' '}
									exists twice. Is it the same?
								</fbt>
							) : (
								<fbt desc="Question whether a diaper product is a misspelled entry of another one">
									Is{' '}
									<fbt:param name="typo">
										<b>{lookalike.remove.name}</b>
									</fbt:param>{' '}
									the same as{' '}
									<fbt:param name="product">
										<b>{lookalike.keep.name}</b>
									</fbt:param>?
								</fbt>
							)}
						</p>
						<div className="grid grid-cols-2 gap-2">
							<Button
								className="h-auto min-h-11 rounded-xl py-2 whitespace-normal"
								onClick={() => keepSeparate(lookalike.keep, lookalike.remove)}
								variant="outline"
							>
								<fbt desc="Button to keep two similar diaper products apart">
									No
								</fbt>
							</Button>
							<Button
								className="h-auto min-h-11 rounded-xl py-2 whitespace-normal"
								onClick={() => merge(lookalike.remove, lookalike.keep)}
							>
								<fbt desc="Button to merge two entries of the same diaper product after being asked whether they are the same">
									Yes, merge
								</fbt>
							</Button>
						</div>
					</section>
				)}

				<section
					aria-labelledby="diaper-settings-purchases"
					className="space-y-2.5"
				>
					<h2
						className="px-1 text-xl font-semibold"
						id="diaper-settings-purchases"
					>
						<fbt desc="Heading for the household diaper purchases list">
							Purchases
						</fbt>
					</h2>
					{purchases.length === 0 ? (
						<p className={cn(care.surface, 'p-4 text-muted-foreground')}>
							<fbt desc="Empty state on the diaper purchases page">
								Log a purchase to see what you pay per diaper.
							</fbt>
						</p>
					) : (
						<ul className={listClass}>
							{shownPurchases.map((purchase) => (
								<PurchaseRow
									dateFormat={dateFormat}
									key={purchase.id}
									money={money}
									onEdit={() => setEditor({ kind: 'purchase', purchase })}
									product={productsById.get(purchase.diaperProductId)}
									purchase={purchase}
								/>
							))}
							{shownPurchases.length < purchases.length && (
								<li>
									<button
										className="min-h-12 w-full px-4 text-start font-medium"
										onClick={() => setShowAllPurchases(true)}
										type="button"
									>
										<fbt desc="Button to list all diaper purchases instead of the latest ones">
											Show all{' '}
											<fbt:param name="count">{purchases.length}</fbt:param>
										</fbt>
									</button>
								</li>
							)}
						</ul>
					)}
				</section>

				<section
					aria-labelledby="diaper-settings-products"
					className="space-y-2.5"
				>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2
							className="px-1 text-xl font-semibold"
							id="diaper-settings-products"
						>
							<fbt desc="Heading for the diaper product settings list">
								Products
							</fbt>
						</h2>
						<Button
							className="min-h-11 rounded-xl border-0 bg-(--care-surface) px-3 shadow-none"
							onClick={() => setEditor({ kind: 'product' })}
							variant="outline"
						>
							<Plus aria-hidden="true" />
							<fbt desc="Secondary button to add a diaper product without logging a purchase">
								Add product
							</fbt>
						</Button>
					</div>
					{activeProducts.length === 0 ? (
						<p className={cn(care.surface, 'p-4 text-muted-foreground')}>
							<fbt desc="Empty state when there are no active products to manage">
								Add a reusable diaper to track its costs, or create a disposable
								product while logging a purchase.
							</fbt>
						</p>
					) : (
						<ul className={listClass}>{activeProducts.map(renderProduct)}</ul>
					)}
					{archivedProducts.length > 0 && (
						<details className="group">
							<summary className="flex min-h-12 cursor-pointer list-none items-center gap-1 rounded-xl px-1 font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
								<ChevronRight
									aria-hidden="true"
									className="size-5 transition-transform group-open:rotate-90"
								/>
								{fbs(
									'No longer in use (' +
										fbs.param('count', archivedProducts.length) +
										')',
									'Expandable section of diaper products that are used up',
								)}
							</summary>
							<ul className={listClass}>
								{archivedProducts.map(renderProduct)}
							</ul>
						</details>
					)}
				</section>
			</div>

			{editor?.kind === 'purchase' && (
				<PurchaseEditor
					initial={editor.purchase}
					lastCount={(productId) => latestPurchase(productId)?.diaperCount}
					lastPurchase={lastPurchase}
					money={money}
					onClose={closeEditor}
					onDelete={removePurchase}
					products={products}
					selectedProfileId={compatibilityProfileId}
					store={store}
				/>
			)}
			{editor?.kind === 'product' && (
				<ProductEditor
					initial={editor.product}
					isUnused={!!editor.product && !references.has(editor.product.id)}
					onClose={closeEditor}
					onDelete={removeProduct}
					onMerge={merge}
					onToggleArchived={toggleArchived}
					products={products}
					selectedProfileId={compatibilityProfileId}
					store={store}
				/>
			)}
		</>
	);
}
