import type { ReactNode } from 'react';
import type { Store } from 'tinybase';
import type {
	DiaperProduct,
	DiaperProductFormData,
	DiaperProductFormValues,
} from '@/types/diaper';
import type {
	DiaperPurchase,
	DiaperPurchaseFormData,
	DiaperPurchaseFormValues,
} from '@/types/diaper-purchase';
import type { SaveIssue } from '../diaper-settings-data';
import type { ProductChoice } from './product-lookup';
import { fbs } from 'fbtee';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { nanoid } from 'nanoid';
import { useMemo, useState } from 'react';
import { CareDialog } from '@/components/care/care-dialog';
import { ChoiceGroup } from '@/components/care/choice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PRODUCT_COLORS } from '@/constants/colors';
import { useEntityForm } from '@/hooks/use-entity-form';
import { diaperProductFormToDataSchema } from '@/types/diaper';
import { diaperPurchaseFormToDataSchema } from '@/types/diaper-purchase';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import {
	isPurchaseProduct,
	normalizeProductName,
	saveProduct,
	savePurchase,
} from '../diaper-settings-data';
import { ProductLookup } from './product-lookup';

type EditorProps = {
	onClose: () => void;
	/** Compatibility metadata for records created here; never shown or asked. */
	selectedProfileId: string | undefined;
	store: Store;
};

function issueText(issue: SaveIssue) {
	switch (issue) {
		case 'duplicate':
			return (
				<fbt desc="Duplicate household diaper product name validation error">
					A product with that name already exists. Use the existing product or
					choose a different name.
				</fbt>
			);
		case 'has-purchases':
			return (
				<fbt desc="Blocked change to a reusable product type because purchases reference this diaper product">
					This product has purchases. Move those purchases to another disposable
					product before making this product reusable.
				</fbt>
			);
		default:
			return (
				<fbt desc="Error shown when a household diaper product or purchase is no longer available for saving or deletion">
					This record or its product is no longer available. Close the editor
					and try again.
				</fbt>
			);
	}
}

function Field({
	children,
	htmlFor,
	label,
}: {
	children: ReactNode;
	htmlFor: string;
	label: ReactNode;
}) {
	return (
		<div className="min-w-0 space-y-1.5">
			<Label htmlFor={htmlFor}>{label}</Label>
			{children}
		</div>
	);
}

export function PurchaseEditor({
	initial,
	lastCount,
	lastPurchase,
	money,
	onClose,
	onDelete,
	products,
	selectedProfileId,
	store,
}: EditorProps & {
	initial?: DiaperPurchase;
	/** How many diapers the product's latest pack had. */
	lastCount: (productId: string) => number | undefined;
	lastPurchase: (productId: string) => string | undefined;
	money: (amount: number) => string;
	onDelete: (purchase: DiaperPurchase) => void;
	products: DiaperProduct[];
}) {
	const [choice, setChoice] = useState<ProductChoice | null>(() => {
		const product = products.find(
			(product) =>
				product.id === initial?.diaperProductId &&
				isPurchaseProduct(product, initial.diaperProductId),
		);
		return product ? { kind: 'existing', product } : null;
	});
	const [draftId, setDraftId] = useState<string>();
	const [issue, setIssue] = useState<SaveIssue>();
	const currentProduct =
		choice?.kind === 'existing'
			? products.find(({ id }) => id === choice.product.id)
			: undefined;
	const productId =
		choice?.kind === 'new'
			? draftId
			: currentProduct &&
				  isPurchaseProduct(currentProduct, initial?.diaperProductId)
				? currentProduct.id
				: undefined;

	const defaultValues = useMemo<DiaperPurchaseFormValues>(
		() => ({
			diaperCount: initial?.diaperCount.toString() ?? '',
			notes: initial?.notes ?? '',
			purchaseDate: initial?.purchaseDate ?? dateToDateInputValue(new Date()),
			totalPrice: initial?.totalPrice.toString() ?? '',
		}),
		[initial],
	);
	const form = useEntityForm<
		DiaperPurchaseFormValues,
		undefined,
		DiaperPurchaseFormData
	>(diaperPurchaseFormToDataSchema, defaultValues, { retainDraft: true });
	const { formState, getValues, register, setValue, watch } = form;
	const count = Number(watch('diaperCount'));
	const price = Number(watch('totalPrice'));

	function onSave(values: DiaperPurchaseFormData) {
		if (!productId) return;
		const error = savePurchase(
			store,
			{
				...initial,
				...values,
				diaperProductId: productId,
				id: initial?.id ?? nanoid(),
			},
			initial
				? { mode: 'edit', original: initial }
				: {
						mode: 'add',
						newProductName: choice?.kind === 'new' ? choice.name : undefined,
						selectedProfileId,
					},
		);
		if (error) setIssue(error);
		else onClose();
	}

	return (
		<CareDialog
			error={issue && issueText(issue)}
			form={form}
			onClose={onClose}
			onSave={onSave}
			saveDisabled={!formState.isValid || !productId}
			title={
				initial ? (
					<fbt desc="Title for editing existing diaper purchase details">
						Edit purchase
					</fbt>
				) : (
					<fbt desc="Title for logging a new diaper purchase">Log purchase</fbt>
				)
			}
		>
			{initial &&
				!products.some(({ id }) => id === initial.diaperProductId) && (
					<p className="text-sm text-muted-foreground">
						<fbt desc="Notice for a purchase whose original diaper product has been deleted">
							The original product is missing. Choose a replacement to keep this
							purchase.
						</fbt>
					</p>
				)}
			<ProductLookup
				allowCreate={!initial}
				currentProductId={initial?.diaperProductId}
				lastPurchase={lastPurchase}
				onChange={(next) => {
					setChoice(next);
					setIssue(undefined);
					if (next?.kind === 'new') setDraftId(nanoid());
					// The same pack usually has the same number of diapers.
					const usual =
						next?.kind === 'existing' ? lastCount(next.product.id) : undefined;
					if (usual && !getValues('diaperCount'))
						setValue('diaperCount', String(usual), { shouldValidate: true });
				}}
				products={products}
				value={choice}
			/>
			<div className="grid grid-cols-2 gap-4">
				<Field
					htmlFor="purchase-diaper-count"
					label={
						<fbt desc="Label for number of diapers bought in a purchase">
							Number of Diapers
						</fbt>
					}
				>
					<Input
						id="purchase-diaper-count"
						inputMode="numeric"
						min="1"
						required
						step="1"
						type="number"
						{...register('diaperCount')}
					/>
				</Field>
				<Field
					htmlFor="purchase-total-price"
					label={
						<fbt desc="Label for total price paid for a diaper purchase">
							Total Price
						</fbt>
					}
				>
					<Input
						id="purchase-total-price"
						inputMode="decimal"
						min="0"
						required
						step="0.01"
						type="number"
						{...register('totalPrice')}
					/>
				</Field>
				<p
					className="col-span-2 -mt-2 text-sm text-muted-foreground empty:hidden"
					role="status"
				>
					{count > 0 && price > 0 && (
						<fbt desc="Price per diaper of the purchase being entered">
							<fbt:param name="price">{money(price / count)}</fbt:param> per
							diaper
						</fbt>
					)}
				</p>
			</div>
			<Field
				htmlFor="purchase-date"
				label={
					<fbt desc="Label for diaper purchase date input">Purchase Date</fbt>
				}
			>
				<Input
					id="purchase-date"
					required
					type="date"
					{...register('purchaseDate')}
				/>
			</Field>
			<Field
				htmlFor="purchase-notes"
				label={<fbt desc="Label for notes input">Notes (optional)</fbt>}
			>
				<Textarea
					className="field-sizing-fixed resize-none py-2.5"
					id="purchase-notes"
					rows={1}
					{...register('notes')}
				/>
			</Field>
			{initial && (
				<Button
					className="min-h-11 justify-self-start px-0 text-destructive hover:bg-transparent"
					onClick={() => onDelete(initial)}
					type="button"
					variant="ghost"
				>
					<Trash2 aria-hidden="true" />
					<fbt desc="Button to delete one diaper purchase">Delete purchase</fbt>
				</Button>
			)}
		</CareDialog>
	);
}

export function ProductEditor({
	initial,
	isUnused,
	onClose,
	onDelete,
	onMerge,
	onToggleArchived,
	products,
	selectedProfileId,
	store,
}: EditorProps & {
	initial?: DiaperProduct;
	isUnused: boolean;
	onDelete: (product: DiaperProduct) => void;
	onMerge: (source: DiaperProduct, target: DiaperProduct) => void;
	onToggleArchived: (product: DiaperProduct) => void;
	products: DiaperProduct[];
}) {
	const [issue, setIssue] = useState<SaveIssue>();
	const defaultValues = useMemo<DiaperProductFormValues>(
		() => ({
			color: initial?.color ?? '',
			costPerDiaper: initial?.costPerDiaper?.toString() ?? '',
			isReusable: initial?.isReusable ?? true,
			name: initial?.name ?? '',
			notes: initial?.notes ?? '',
			upfrontCost: initial?.upfrontCost?.toString() ?? '',
		}),
		[initial],
	);
	const form = useEntityForm<
		DiaperProductFormValues,
		undefined,
		DiaperProductFormData
	>(diaperProductFormToDataSchema, defaultValues, { retainDraft: true });
	const { formState, register, setValue, watch } = form;
	const isReusable = watch('isReusable');
	const name = normalizeProductName(watch('name'));
	// Renaming a typo to the right name means: this is that product.
	const sameName =
		initial &&
		products.find(
			(product) =>
				product.id !== initial.id &&
				product.isReusable === initial.isReusable &&
				normalizeProductName(product.name) === name,
		);

	function onSave(values: DiaperProductFormData) {
		const error = saveProduct(
			store,
			{
				...initial,
				...values,
				color:
					values.color ||
					PRODUCT_COLORS[Math.floor(Math.random() * PRODUCT_COLORS.length)],
				// What a disposable costs comes from its purchases.
				costPerDiaper: values.isReusable ? values.costPerDiaper : undefined,
				id: initial?.id ?? nanoid(),
			},
			// An existing product keeps its stored profile; a new one records the
			// selected profile for Classic compatibility only.
			initial ? initial.profileId : selectedProfileId,
			Boolean(initial),
		);
		if (error) setIssue(error);
		else onClose();
	}

	return (
		<CareDialog
			error={
				issue === 'duplicate' && initial && sameName ? (
					<div className="flex items-center justify-between gap-3">
						<span>
							<fbt desc="Offer to merge when a diaper product is renamed to a name that exists">
								This product exists already.
							</fbt>
						</span>
						<Button
							className="min-h-11 shrink-0"
							onClick={() => onMerge(initial, sameName)}
							type="button"
							variant="outline"
						>
							<fbt desc="Button to merge two entries of the same diaper product">
								Merge
							</fbt>
						</Button>
					</div>
				) : (
					issue && issueText(issue)
				)
			}
			form={form}
			onClose={onClose}
			onSave={onSave}
			saveDisabled={!formState.isValid}
			title={
				initial ? (
					<fbt desc="Title for the form to edit a diaper product">
						Edit product
					</fbt>
				) : (
					<fbt desc="Title for the form to add a diaper product without logging a purchase">
						Add product
					</fbt>
				)
			}
		>
			<Field
				htmlFor="product-name"
				label={<fbt desc="Label for product name input">Product Name</fbt>}
			>
				<Input
					id="product-name"
					placeholder={fbs(
						'e.g. Pampers Size 1',
						'Placeholder for product name',
					)}
					required
					{...register('name')}
				/>
			</Field>
			<ChoiceGroup<'disposable' | 'reusable'>
				legend={
					<fbt desc="Label of the choice between disposable and cloth diapers">
						Kind
					</fbt>
				}
				onChange={(kind) => {
					const reusable = kind === 'reusable';
					setValue('isReusable', reusable, { shouldValidate: true });
					if (!reusable) {
						setValue('costPerDiaper', '', { shouldValidate: true });
						setValue('upfrontCost', '', { shouldValidate: true });
					}
				}}
				options={[
					{
						label: (
							<fbt desc="Type of a disposable diaper product in the household product list">
								Disposable
							</fbt>
						),
						value: 'disposable',
					},
					{
						label: (
							<fbt desc="Type of a reusable diaper product in the household product list">
								Reusable
							</fbt>
						),
						value: 'reusable',
					},
				]}
				value={isReusable ? 'reusable' : 'disposable'}
			/>
			{isReusable && (
				<div className="grid grid-cols-2 gap-4">
					<Field
						htmlFor="product-upfront-cost"
						label={
							<fbt desc="Label for reusable diaper upfront cost input">
								Upfront Cost
							</fbt>
						}
					>
						<Input
							id="product-upfront-cost"
							inputMode="decimal"
							min="0"
							step="0.01"
							type="number"
							{...register('upfrontCost')}
						/>
					</Field>
					<Field
						htmlFor="product-cost"
						label={
							<fbt desc="Label for what using a cloth diaper once costs, such as washing">
								Cost per use
							</fbt>
						}
					>
						<Input
							id="product-cost"
							inputMode="decimal"
							min="0"
							step="0.01"
							type="number"
							{...register('costPerDiaper')}
						/>
					</Field>
				</div>
			)}
			<Field
				htmlFor="product-notes"
				label={<fbt desc="Label for notes input">Notes (optional)</fbt>}
			>
				<Textarea
					className="field-sizing-fixed resize-none py-2.5"
					id="product-notes"
					rows={1}
					{...register('notes')}
				/>
			</Field>
			{initial &&
				(isUnused ? (
					<Button
						className="min-h-11 justify-self-start px-0 text-destructive hover:bg-transparent"
						onClick={() => onDelete(initial)}
						type="button"
						variant="ghost"
					>
						<Trash2 aria-hidden="true" />
						<fbt desc="Button to delete a diaper product that was never used">
							Delete product
						</fbt>
					</Button>
				) : (
					<Button
						className="min-h-11 justify-self-start px-0 hover:bg-transparent"
						onClick={() => onToggleArchived(initial)}
						type="button"
						variant="ghost"
					>
						{initial.archived ? (
							<>
								<ArchiveRestore aria-hidden="true" />
								<fbt desc="Button to offer an archived diaper product again">
									Use again
								</fbt>
							</>
						) : (
							<>
								<Archive aria-hidden="true" />
								<fbt desc="Button to archive a diaper product that is used up; its history stays">
									No longer in use
								</fbt>
							</>
						)}
					</Button>
				))}
		</CareDialog>
	);
}
