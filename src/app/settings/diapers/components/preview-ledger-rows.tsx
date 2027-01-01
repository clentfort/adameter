import type { MouseEventHandler } from 'react';
import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { fbs } from 'fbtee';
import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';

const rowButtonClass =
	'min-h-11 w-full min-w-0 rounded-sm text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring';

type RowProps = {
	money: (amount: number) => string;
	onEdit: MouseEventHandler<HTMLButtonElement>;
	owner: string;
};

export function PurchaseRow({
	dateFormat,
	money,
	onEdit,
	owner,
	product,
	purchase,
}: RowProps & {
	dateFormat: Intl.DateTimeFormat;
	product: DiaperProduct | undefined;
	purchase: DiaperPurchase;
}) {
	const id = useId();
	const date = new Date(`${purchase.purchaseDate}T12:00:00`);
	return (
		<li className="py-1">
			<button
				aria-describedby={`${id}-amount ${purchase.isEstimated ? `${id}-estimated` : ''}`.trim()}
				aria-labelledby={`${id}-product ${id}-owner ${id}-date`}
				className={`${rowButtonClass} grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 px-1 py-2`}
				onClick={onEdit}
				type="button"
			>
				<span className="min-w-0">
					<span className="block wrap-anywhere" id={`${id}-product`}>
						{product?.name ?? (
							<fbt desc="Title for a diaper purchase with a missing product reference">
								Unknown product
							</fbt>
						)}
					</span>
					<span
						className="block wrap-anywhere text-sm text-muted-foreground"
						id={`${id}-owner`}
					>
						{owner}
					</span>
					<time
						className="block text-sm text-muted-foreground"
						dateTime={purchase.purchaseDate}
						id={`${id}-date`}
					>
						{Number.isNaN(date.getTime())
							? purchase.purchaseDate
							: dateFormat.format(date)}
					</time>
					{purchase.isEstimated && (
						<span
							className="block text-sm text-muted-foreground"
							id={`${id}-estimated`}
						>
							<fbt desc="Text marking a diaper purchase estimated from former manual cost">
								Estimated
							</fbt>
						</span>
					)}
				</span>
				<span className="text-right tabular-nums" id={`${id}-amount`}>
					<span className="block">{money(purchase.totalPrice)}</span>
					<span className="block text-sm text-muted-foreground">
						<fbt desc="Number of diapers in a logged purchase">
							<fbt:plural
								count={purchase.diaperCount}
								many="diapers"
								showCount="yes"
							>
								diaper
							</fbt:plural>
						</fbt>
					</span>
					<span className="block text-sm text-muted-foreground">
						<fbt desc="Price per diaper in an individual purchase">
							<fbt:param name="unitPrice">
								{money(purchase.totalPrice / purchase.diaperCount)}
							</fbt:param>{' '}
							each
						</fbt>
					</span>
				</span>
				<ChevronRight
					aria-hidden="true"
					className="size-4 text-muted-foreground"
				/>
			</button>
		</li>
	);
}

export function ProductRow({
	average,
	money,
	onEdit,
	onToggleArchived,
	owner,
	product,
}: RowProps & {
	average: number | undefined;
	onToggleArchived: MouseEventHandler<HTMLButtonElement>;
	product: DiaperProduct;
}) {
	const id = useId();
	const perDiaper = product.isReusable ? product.costPerDiaper : average;
	const upfrontCost = product.isReusable ? product.upfrontCost : undefined;
	const costIds = [
		perDiaper !== undefined ? `${id}-unit` : '',
		upfrontCost !== undefined ? `${id}-upfront` : '',
	]
		.filter(Boolean)
		.join(' ');
	return (
		<li className="flex items-center gap-1 py-1">
			<button
				aria-describedby={costIds || undefined}
				aria-labelledby={`${id}-name ${id}-owner`}
				className={`${rowButtonClass} px-1 py-2`}
				onClick={onEdit}
				type="button"
			>
				<span className="block wrap-anywhere" id={`${id}-name`}>
					{product.name}
				</span>
				<span
					className="block text-sm text-muted-foreground"
					id={`${id}-owner`}
				>
					{product.isReusable ? (
						<fbt desc="A reusable diaper product with its named owner in settings">
							Reusable for <fbt:param name="owner">{owner}</fbt:param>
						</fbt>
					) : (
						<fbt desc="A disposable diaper product with its named owner in settings">
							Disposable for <fbt:param name="owner">{owner}</fbt:param>
						</fbt>
					)}
				</span>
				{perDiaper !== undefined && (
					<span
						className="block text-sm text-muted-foreground tabular-nums"
						id={`${id}-unit`}
					>
						{product.isReusable ? (
							<fbt desc="Manual cost per reusable diaper in the product list">
								<fbt:param name="cost">{money(perDiaper)}</fbt:param> per diaper
							</fbt>
						) : (
							<fbt desc="Average price per diaper for a disposable product from purchase totals">
								<fbt:param name="cost">{money(perDiaper)}</fbt:param> per diaper
								on average
							</fbt>
						)}
					</span>
				)}
				{upfrontCost !== undefined && (
					<span
						className="block text-sm text-muted-foreground tabular-nums"
						id={`${id}-upfront`}
					>
						<fbt desc="Upfront cost of a reusable diaper product">
							<fbt:param name="cost">{money(upfrontCost)}</fbt:param> upfront
						</fbt>
					</span>
				)}
			</button>
			<Button
				aria-label={
					product.archived
						? fbs(
								'Restore ' +
									fbs.param('product', product.name) +
									' for ' +
									fbs.param('owner', owner),
								'Accessible restore action for a named diaper product and its owner',
							)
						: fbs(
								'Archive ' +
									fbs.param('product', product.name) +
									' for ' +
									fbs.param('owner', owner),
								'Accessible archive action for a named diaper product and its owner',
							)
				}
				className="min-h-11"
				onClick={onToggleArchived}
				variant="ghost"
			>
				{product.archived ? (
					<fbt desc="Button to restore an archived diaper product">Restore</fbt>
				) : (
					<fbt desc="Button to archive a diaper product without deleting its data">
						Archive
					</fbt>
				)}
			</Button>
		</li>
	);
}
