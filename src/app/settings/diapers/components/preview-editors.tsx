import type { Store } from 'tinybase';
import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import type { Profile } from '@/types/profile';
import type { SaveIssue } from '../diaper-settings-data';
import type { ProductChoice } from './product-lookup';
import { nanoid } from 'nanoid';
import { useId, useState } from 'react';
import DiaperPurchaseForm from '@/components/diaper-purchase-form';
import ProductForm from '@/components/product-form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
	deletePurchase,
	isPurchaseProduct,
	saveProduct,
	savePurchase,
} from '../diaper-settings-data';
import { ProductLookup } from './product-lookup';

type EditorProps = {
	onClose: () => void;
	ownerName: (id: string | undefined) => string;
	profiles: Profile[];
	selectedOwnerId: string | undefined;
	store: Store;
};

function EditorIssue({ issue }: { issue: SaveIssue | undefined }) {
	if (!issue) return null;

	return (
		<p className="text-sm text-destructive" role="alert">
			{issue === 'duplicate' ? (
				<fbt desc="Duplicate diaper product name validation error">
					This profile already has a product with that name. Use the existing
					product or choose a different name.
				</fbt>
			) : issue === 'has-purchases' ? (
				<fbt desc="Blocked change to a reusable product type because purchases reference this diaper product">
					This product has purchases. Move those purchases to another disposable
					product before making this product reusable.
				</fbt>
			) : (
				<fbt desc="Error shown when a diaper product or purchase is no longer available for saving or deletion">
					This record or its product is no longer available for this profile.
					Close the editor and try again.
				</fbt>
			)}
		</p>
	);
}

function PurchaseOwner({
	onChange,
	ownerId,
	ownerName,
	profiles,
}: {
	onChange?: (id: string) => void;
	ownerId: string | undefined;
	ownerName: EditorProps['ownerName'];
	profiles: Profile[];
}) {
	const id = useId();
	if (!onChange || profiles.length < 2) {
		return (
			<p className="text-sm text-muted-foreground">
				<fbt desc="Shows the named child profile that owns the diaper purchase or product">
					Profile: <fbt:param name="owner">{ownerName(ownerId)}</fbt:param>
				</fbt>
			</p>
		);
	}

	return (
		<div className="space-y-2">
			<Label htmlFor={id}>
				<fbt desc="Label for selecting the owner of a new diaper purchase or product">
					Profile
				</fbt>
			</Label>
			<select
				className="h-11 w-full rounded-md border border-input bg-background px-2.5 text-base focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
				id={id}
				onChange={(event) => onChange(event.currentTarget.value)}
				value={ownerId ?? ''}
			>
				{!profiles.some(({ id }) => id === ownerId) && (
					<option disabled value="">
						<fbt desc="Prompt to select a valid owner for a new diaper purchase or product">
							Choose a profile
						</fbt>
					</option>
				)}
				{profiles.map(({ id }) => (
					<option key={id} value={id}>
						{ownerName(id)}
					</option>
				))}
			</select>
		</div>
	);
}

export function PurchaseEditor({
	initial,
	onClose,
	ownerName,
	products,
	profiles,
	selectedOwnerId,
	store,
}: EditorProps & { initial?: DiaperPurchase; products: DiaperProduct[] }) {
	const [ownerId, setOwnerId] = useState(
		initial ? initial.profileId : selectedOwnerId,
	);
	const [choice, setChoice] = useState<ProductChoice | null>(() => {
		const product = products.find(
			(product) =>
				product.id === initial?.diaperProductId &&
				isPurchaseProduct(product, ownerId, initial.diaperProductId),
		);
		return product ? { kind: 'existing', product } : null;
	});
	const [draftId, setDraftId] = useState<string>();
	const [issue, setIssue] = useState<SaveIssue>();
	const [confirmDelete, setConfirmDelete] = useState(false);
	const currentProduct =
		choice?.kind === 'existing'
			? products.find(({ id }) => id === choice.product.id)
			: undefined;
	const productId =
		choice?.kind === 'new'
			? draftId
			: currentProduct &&
				  isPurchaseProduct(currentProduct, ownerId, initial?.diaperProductId)
				? currentProduct.id
				: undefined;

	function onSave(purchase: DiaperPurchase) {
		const error = savePurchase(
			store,
			purchase,
			initial
				? { mode: 'edit', original: initial }
				: {
						mode: 'add',
						newProductName: choice?.kind === 'new' ? choice.name : undefined,
						ownerId,
					},
		);
		if (error) setIssue(error);
		else onClose();
	}

	return (
		<>
			<PurchaseOwner
				onChange={
					initial
						? undefined
						: (nextId) => {
								setOwnerId(nextId);
								setChoice(null);
								setIssue(undefined);
							}
				}
				ownerId={ownerId}
				ownerName={ownerName}
				profiles={profiles}
			/>
			<DiaperPurchaseForm
				initialData={initial}
				onCancel={onClose}
				onSave={onSave}
				productField={
					<>
						{initial &&
							!products.some(({ id }) => id === initial.diaperProductId) && (
								<p className="text-sm text-muted-foreground">
									<fbt desc="Notice for a purchase whose original diaper product has been deleted">
										The original product is missing. Choose a replacement to
										keep this purchase.
									</fbt>
								</p>
							)}
						<ProductLookup
							allowCreate={!initial}
							currentProductId={initial?.diaperProductId}
							key={ownerId ?? ''}
							onChange={(next) => {
								setChoice(next);
								setIssue(undefined);
								if (next?.kind === 'new') setDraftId(nanoid());
							}}
							ownerId={ownerId}
							ownerName={ownerName}
							products={products}
							value={choice}
						/>
					</>
				}
				productId={productId}
			/>
			<EditorIssue issue={issue} />
			{initial && (
				<div className="mt-3 border-t pt-2">
					{confirmDelete ? (
						<>
							<p className="text-sm text-muted-foreground" role="status">
								<fbt desc="Inline confirmation question before deleting a diaper purchase">
									Delete this purchase? Diaper changes won’t be deleted.
								</fbt>
							</p>
							<div className="mt-2 flex flex-wrap gap-2">
								<Button
									onClick={() => setConfirmDelete(false)}
									variant="outline"
								>
									<fbt desc="Cancel deletion and continue editing a diaper purchase">
										Keep purchase
									</fbt>
								</Button>
								<Button
									onClick={() => {
										if (deletePurchase(store, initial)) onClose();
										else setIssue('stale');
									}}
									variant="destructive"
								>
									<fbt desc="Confirm permanent deletion of one diaper purchase">
										Delete purchase
									</fbt>
								</Button>
							</div>
						</>
					) : (
						<Button
							className="text-destructive"
							onClick={() => setConfirmDelete(true)}
							variant="ghost"
						>
							<fbt desc="Open confirmation to delete a diaper purchase">
								Delete purchase…
							</fbt>
						</Button>
					)}
				</div>
			)}
		</>
	);
}

export function ProductEditor({
	initial,
	onClose,
	ownerName,
	profiles,
	selectedOwnerId,
	store,
}: EditorProps & { initial?: DiaperProduct }) {
	const [ownerId, setOwnerId] = useState(
		initial ? initial.profileId : selectedOwnerId,
	);
	const [issue, setIssue] = useState<SaveIssue>();
	return (
		<>
			<PurchaseOwner
				onChange={
					initial
						? undefined
						: (nextId) => {
								setOwnerId(nextId);
								setIssue(undefined);
							}
				}
				ownerId={ownerId}
				ownerName={ownerName}
				profiles={profiles}
			/>
			<ProductForm
				initialData={initial}
				onCancel={onClose}
				onSave={(product) => {
					const error = saveProduct(store, product, ownerId, Boolean(initial));
					if (error) setIssue(error);
					else onClose();
				}}
			/>
			<EditorIssue issue={issue} />
		</>
	);
}
