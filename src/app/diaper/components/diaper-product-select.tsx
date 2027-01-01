import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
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
import {
	useDiaperProduct,
	useFrecencySortedDiaperProductIds,
} from '@/hooks/use-diaper-products';
import { useUpsertDiaperPurchase } from '@/hooks/use-diaper-purchases';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { careChildName } from './care-draft-child';
import { LogPurchaseDialog } from './log-purchase-dialog';

interface DiaperProductSelectItemProps {
	currentProductId: string | undefined;
	productId: string;
	profileId?: string;
	selectedProductId: string;
	sharedOwners?: Profile[];
}

function DiaperProductSelectItem({
	currentProductId,
	productId,
	profileId,
	selectedProductId,
	sharedOwners,
}: DiaperProductSelectItemProps) {
	const product = useDiaperProduct(productId, true);

	if (!product) {
		return null;
	}

	if (
		product.archived &&
		product.id !== selectedProductId &&
		product.id !== currentProductId
	) {
		return null;
	}

	const crossOwner = !!profileId && product.profileId !== profileId;
	if (
		crossOwner &&
		product.id !== currentProductId &&
		!(sharedOwners && product.isReusable && !product.archived)
	)
		return null;

	const owner =
		crossOwner &&
		sharedOwners?.find((profile) => profile.id === product.profileId);
	return (
		<SelectItem value={product.id}>
			{owner ? (
				<fbt desc="A reusable diaper product option and the child profile where the product is managed">
					<fbt:param name="product">{product.name}</fbt:param>{' '}
					(<fbt:param name="owner">{careChildName(owner)}</fbt:param>)
				</fbt>
			) : (
				product.name
			)}
		</SelectItem>
	);
}

export interface DiaperProductSelectProps {
	currentProductId?: string;
	onChange: (id: string) => void;
	preview?: boolean;
	profileId?: string;
	value: string;
}

export function DiaperProductSelect({
	currentProductId,
	onChange,
	preview = false,
	profileId,
	value,
}: DiaperProductSelectProps): ReactNode {
	const [isLoggingPurchase, setIsLoggingPurchase] = useState(false);
	const upsertPurchase = useUpsertDiaperPurchase();
	const [browsedChildId] = useSelectedProfileId();
	const profiles = useProfilesSnapshot();
	const canLogPurchase = !preview;
	const sortedProductIds = useFrecencySortedDiaperProductIds(
		undefined,
		profileId,
	);
	const selectedProduct = useDiaperProduct(
		value.length > 0 ? value : undefined,
		!!profileId || value === currentProductId,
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
							<SelectTrigger
								className={preview ? 'min-h-11 w-full' : 'w-full'}
								id="edit-diaper-product"
							>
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
										key={productId}
										productId={productId}
										profileId={profileId ?? browsedChildId}
										selectedProductId={value}
										sharedOwners={profileId ? profiles : undefined}
									/>
								))}
							</SelectContent>
						</Select>
					</div>
					{canLogPurchase && (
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
					)}
				</div>
			</div>

			{isLoggingPurchase && canLogPurchase && (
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
