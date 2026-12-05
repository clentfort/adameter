'use client';

import type { DiaperPurchase } from '@/types/diaper-purchase';
import { fbs, fbt } from 'fbtee';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { getPurchaseAverages } from '@/utils/diaper-purchase-averages';
import { formatCurrency } from '@/utils/format-currency';

interface DiaperPurchaseListProps {
	onAdd: () => void;
	onDelete: (purchaseId: string) => void;
	onEdit: (purchaseId: string) => void;
	productId: string;
	purchases: DiaperPurchase[];
}

export default function DiaperPurchaseList({
	onAdd,
	onDelete,
	onEdit,
	productId,
	purchases,
}: DiaperPurchaseListProps) {
	const [currency] = useCurrency();
	const { locale } = useLanguage();

	const productPurchases = useMemo(
		() =>
			purchases
				.filter((purchase) => purchase.diaperProductId === productId)
				.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate)),
		[productId, purchases],
	);
	const average = useMemo(
		() => getPurchaseAverages(productPurchases).get(productId),
		[productId, productPurchases],
	);

	return (
		<div className="space-y-4 w-full">
			<p className="text-sm text-muted-foreground">
				{average === undefined ? (
					<fbt desc="Shown when a diaper product has no purchases yet">
						Log your diaper purchases to calculate the average cost per diaper.
					</fbt>
				) : (
					<fbt desc="Average cost per diaper calculated from purchases">
						Average cost per diaper:{' '}
						<fbt:param name="average">
							{formatCurrency(average, currency, locale)}
						</fbt:param>
					</fbt>
				)}
			</p>

			<Button
				className="w-full h-12 flex items-center gap-2 justify-center"
				onClick={onAdd}
			>
				<Plus className="h-5 w-5" />
				<fbt desc="Button to log a new diaper purchase">Add Purchase</fbt>
			</Button>

			<div className="space-y-2">
				{productPurchases.map((purchase) => (
					<div
						className="flex items-center justify-between p-4 bg-card rounded-xl border shadow-sm"
						key={purchase.id}
					>
						<button
							className="flex-grow text-left"
							onClick={() => onEdit(purchase.id)}
							type="button"
						>
							<div className="flex items-center gap-2">
								<p className="font-medium">
									{new Date(
										`${purchase.purchaseDate}T12:00:00`,
									).toLocaleDateString(locale.replace('_', '-'))}
								</p>
								{purchase.isEstimated && (
									<span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full dark:bg-amber-900/30 dark:text-amber-400">
										<fbt desc="Badge for a diaper purchase estimated from a former manual cost">
											Estimated
										</fbt>
									</span>
								)}
							</div>
							<p className="text-xs text-muted-foreground">
								<fbt desc="Summary of a diaper purchase">
									<fbt:param name="count">{purchase.diaperCount}</fbt:param>{' '}
									diapers for{' '}
									<fbt:param name="total">
										{formatCurrency(purchase.totalPrice, currency, locale)}
									</fbt:param>{' '}
									(<fbt:param name="perDiaper">
										{formatCurrency(
											purchase.totalPrice / purchase.diaperCount,
											currency,
											locale,
										)}
									</fbt:param>{' '}
									each)
								</fbt>
							</p>
						</button>
						<Button
							aria-label={fbs(
								'Delete purchase',
								'Accessible label for the delete diaper purchase button',
							)}
							onClick={() => onDelete(purchase.id)}
							size="icon"
							variant="ghost"
						>
							<Trash2 className="h-4 w-4 text-destructive" />
						</Button>
					</div>
				))}
			</div>
		</div>
	);
}
