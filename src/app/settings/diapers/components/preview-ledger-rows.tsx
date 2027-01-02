import type { ReactNode } from 'react';
import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { cn } from 'cn';
import { ChevronRight, Package, Recycle } from 'lucide-react';
import { useId } from 'react';
import care from '@/components/care/care.module.css';

const rowClass =
	'flex min-h-16 w-full min-w-0 items-center gap-3 px-4 py-3 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

function Secondary({ children }: { children: ReactNode }) {
	return (
		<span className="block text-sm leading-snug wrap-anywhere text-muted-foreground tabular-nums">
			{children}
		</span>
	);
}

export function PurchaseRow({
	dateFormat,
	money,
	onEdit,
	product,
	purchase,
}: {
	dateFormat: Intl.DateTimeFormat;
	money: (amount: number) => string;
	onEdit: () => void;
	product: DiaperProduct | undefined;
	purchase: DiaperPurchase;
}) {
	const id = useId();
	const date = new Date(`${purchase.purchaseDate}T12:00:00`);
	return (
		<li>
			<button
				aria-describedby={`${id}-amount`}
				aria-labelledby={`${id}-product ${id}-date`}
				className={rowClass}
				onClick={onEdit}
				type="button"
			>
				<span className="min-w-0 flex-1">
					<span
						className="block leading-snug font-semibold wrap-anywhere"
						id={`${id}-product`}
					>
						{product?.name ?? (
							<fbt desc="Title for a diaper purchase with a missing product reference">
								Unknown product
							</fbt>
						)}
					</span>
					<Secondary>
						<time dateTime={purchase.purchaseDate} id={`${id}-date`}>
							{Number.isNaN(date.getTime())
								? purchase.purchaseDate
								: dateFormat.format(date)}
						</time>
					</Secondary>
				</span>
				<span className="shrink-0 text-end" id={`${id}-amount`}>
					<span className="block leading-snug font-semibold tabular-nums">
						{money(purchase.totalPrice)}
					</span>
					<Secondary>
						{purchase.isEstimated ? (
							<fbt desc="Text marking a diaper purchase estimated from former manual cost">
								Estimated
							</fbt>
						) : (
							<fbt desc="Number of diapers in a logged purchase">
								<fbt:plural
									count={purchase.diaperCount}
									many="diapers"
									showCount="yes"
								>
									diaper
								</fbt:plural>
							</fbt>
						)}
					</Secondary>
				</span>
			</button>
		</li>
	);
}

export function ProductRow({
	average,
	money,
	onEdit,
	product,
}: {
	average: number | undefined;
	money: (amount: number) => string;
	onEdit: () => void;
	product: DiaperProduct;
}) {
	const id = useId();
	// Sizes are what tells products of one brand apart.
	const size = /\d+/.exec(product.name.match(/\d+\D*$/)?.[0] ?? '')?.[0];
	const perDiaper = product.isReusable ? product.costPerDiaper : average;
	return (
		<li>
			<button
				aria-describedby={`${id}-cost`}
				aria-labelledby={`${id}-name ${id}-type`}
				className={rowClass}
				onClick={onEdit}
				type="button"
			>
				<span
					aria-hidden="true"
					className={cn(
						care.tile,
						product.isReusable ? care.cloth : care.disposable,
					)}
				>
					{size ? (
						size
					) : product.isReusable ? (
						<Recycle className="size-5" />
					) : (
						<Package className="size-5" />
					)}
				</span>
				<span className="min-w-0 flex-1">
					<span
						className="block leading-snug font-semibold wrap-anywhere"
						id={`${id}-name`}
					>
						{product.name}
					</span>
					<Secondary>
						<span id={`${id}-type`}>
							{product.isReusable ? (
								<fbt desc="Type of a reusable diaper product in the household product list">
									Reusable
								</fbt>
							) : (
								<fbt desc="Type of a disposable diaper product in the household product list">
									Disposable
								</fbt>
							)}
						</span>
					</Secondary>
				</span>
				<span className="shrink-0 text-end" id={`${id}-cost`}>
					{perDiaper !== undefined && (
						<>
							<span className="block leading-snug font-semibold tabular-nums">
								{money(perDiaper)}
							</span>
							<Secondary>
								{product.isReusable ? (
									<fbt desc="Below the cost of a cloth diaper">per use</fbt>
								) : (
									<fbt desc="Below the average price of a disposable diaper">
										per diaper
									</fbt>
								)}
							</Secondary>
						</>
					)}
				</span>
				<ChevronRight
					aria-hidden="true"
					className="-mr-1 size-5 shrink-0 text-muted-foreground"
				/>
			</button>
		</li>
	);
}
