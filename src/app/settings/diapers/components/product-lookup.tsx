import type { DiaperProduct } from '@/types/diaper';
import { Combobox } from '@base-ui/react/combobox';
import { fbs } from 'fbtee';
import { ChevronDown, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	cleanProductName,
	hasDuplicateName,
	isPurchaseProduct,
	matchesProductName,
	normalizeProductName,
} from '../diaper-settings-data';

export type ProductChoice =
	{ kind: 'existing'; product: DiaperProduct } | { kind: 'new'; name: string };

function choiceName(choice: ProductChoice) {
	return choice.kind === 'existing' ? choice.product.name : choice.name;
}

function sameChoice(a: ProductChoice, b: ProductChoice) {
	return a.kind === 'existing' && b.kind === 'existing'
		? a.product.id === b.product.id
		: a.kind === 'new' && b.kind === 'new' && a.name === b.name;
}

export function ProductLookup({
	allowCreate,
	currentProductId,
	lastPurchase,
	onChange,
	products,
	value,
}: {
	allowCreate: boolean;
	currentProductId?: string;
	/** Formatted last purchase date per product, to tell identical names apart. */
	lastPurchase: (productId: string) => string | undefined;
	onChange: (choice: ProductChoice | null) => void;
	products: DiaperProduct[];
	value: ProductChoice | null;
}) {
	const inputId = useId();
	const hintId = useId();
	const [input, setInput] = useState(value ? choiceName(value) : '');
	const query =
		value && choiceName(value) === input ? '' : normalizeProductName(input);
	const matchingProducts = products.filter((product) => {
		if (!query) return isPurchaseProduct(product, currentProductId);
		const name = normalizeProductName(product.name);
		return (
			name === query || (!product.archived && matchesProductName(name, query))
		);
	});
	const nameCounts = new Map<string, number>();
	for (const product of matchingProducts) {
		const name = normalizeProductName(product.name);
		nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
	}
	const items: ProductChoice[] = matchingProducts.map((product) => ({
		kind: 'existing',
		product,
	}));
	if (allowCreate && query && !hasDuplicateName(products, input)) {
		items.push({ kind: 'new', name: cleanProductName(input) });
	}

	function sameNameDetail(product: DiaperProduct) {
		if ((nameCounts.get(normalizeProductName(product.name)) ?? 0) < 2)
			return null;
		const date = lastPurchase(product.id);
		return (
			<span className="text-xs text-muted-foreground">
				{date ? (
					<fbt desc="Tells apart diaper products with the same name by their latest purchase date">
						Last bought <fbt:param name="date">{date}</fbt:param>
					</fbt>
				) : (
					<fbt desc="Tells apart diaper products with the same name when one has no purchases">
						No purchases yet
					</fbt>
				)}
			</span>
		);
	}

	return (
		<div className="space-y-2">
			<Label htmlFor={inputId}>
				<fbt desc="Label for the product search in the diaper purchase editor">
					Product
				</fbt>
			</Label>
			<Combobox.Root<ProductChoice>
				filter={null}
				inputValue={input}
				isItemEqualToValue={sameChoice}
				items={items}
				itemToStringLabel={choiceName}
				onInputValueChange={(next, { reason }) => {
					if (reason !== 'input-change') return;
					setInput(next);
					if (value) onChange(null);
				}}
				onValueChange={(choice) => {
					onChange(choice);
					setInput(choice ? choiceName(choice) : '');
				}}
				value={value}
			>
				<Combobox.InputGroup className="relative">
					<Combobox.Input
						aria-describedby={value?.kind === 'new' ? hintId : undefined}
						className="h-11 rounded-xl pr-11"
						id={inputId}
						placeholder={fbs(
							'Search diaper products',
							'Placeholder in the diaper purchase product lookup',
						)}
						render={<Input />}
					/>
					<Combobox.Trigger
						aria-label={fbs(
							'Show products',
							'Accessible label for expanding the diaper product lookup',
						)}
						className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring"
					>
						<ChevronDown
							aria-hidden="true"
							className="size-4 text-muted-foreground"
						/>
					</Combobox.Trigger>
				</Combobox.InputGroup>
				<Combobox.Portal>
					<Combobox.Positioner
						align="start"
						className="z-[60] w-(--anchor-width)"
						sideOffset={4}
					>
						<Combobox.Popup className="max-h-[min(18rem,var(--available-height))] overflow-auto rounded-xl bg-popover py-1 text-base text-popover-foreground shadow-lg ring-1 ring-foreground/10">
							<Combobox.Empty className="px-3 py-2 empty:hidden">
								<fbt desc="Empty results in the disposable diaper product lookup">
									No matching disposable products.
								</fbt>
							</Combobox.Empty>
							<Combobox.List>
								{(choice: ProductChoice) => (
									<Combobox.Item
										className="flex min-h-11 cursor-default flex-col justify-center px-3 py-2 outline-none data-highlighted:bg-muted data-disabled:cursor-not-allowed data-disabled:text-muted-foreground"
										disabled={
											choice.kind === 'existing' &&
											!isPurchaseProduct(choice.product, currentProductId)
										}
										key={
											choice.kind === 'existing'
												? `product:${choice.product.id}`
												: 'create'
										}
										value={choice}
									>
										{choice.kind === 'existing' ? (
											<>
												<span className="wrap-anywhere">
													{choice.product.name}{' '}
												</span>
												{sameNameDetail(choice.product)}
												{choice.product.archived && (
													<span className="text-xs">
														<fbt desc="An archived product is unavailable to new purchases until restored">
															Archived. Restore it in Products to use it again.
														</fbt>
													</span>
												)}
												{choice.product.isReusable && (
													<span className="text-xs">
														<fbt desc="Reusable products have cost fields rather than purchase entries">
															Reusable. Set costs in Products instead.
														</fbt>
													</span>
												)}
											</>
										) : (
											<>
												<div className="flex items-center gap-1.5 wrap-anywhere">
													<Plus
														aria-hidden="true"
														className="size-4 shrink-0"
													/>
													<fbt desc="Option to create a named disposable diaper product along with a new purchase">
														Create{' '}
														<fbt:param name="product">{choice.name}</fbt:param>
													</fbt>
												</div>
												<span className="text-xs text-muted-foreground">
													<fbt desc="Description of the household diaper product that will be created on purchase save">
														New disposable product
													</fbt>
												</span>
											</>
										)}
									</Combobox.Item>
								)}
							</Combobox.List>
						</Combobox.Popup>
					</Combobox.Positioner>
				</Combobox.Portal>
			</Combobox.Root>
			{value?.kind === 'new' && (
				<p className="text-sm text-muted-foreground" id={hintId}>
					<fbt desc="Clarifies that a new disposable product is only created on saving the purchase">
						This disposable product will be created when you save.
					</fbt>
				</p>
			)}
		</div>
	);
}
