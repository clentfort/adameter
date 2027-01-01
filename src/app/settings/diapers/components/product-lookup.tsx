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

function matchesName(name: string, query: string) {
	if (name.includes(query)) return true;
	// Suggest one-letter variants of meaningful searches, without merging them.
	if (query.length < 4 || Math.abs(name.length - query.length) > 1)
		return false;
	if (name.length === query.length) {
		return (
			[...query].filter((letter, index) => letter !== name[index]).length <= 1
		);
	}
	const [shorter, longer] =
		name.length < query.length ? [name, query] : [query, name];
	const firstDifference = [...shorter].findIndex(
		(letter, index) => letter !== longer[index],
	);
	return (
		firstDifference === -1 ||
		shorter.slice(firstDifference) === longer.slice(firstDifference + 1)
	);
}

export function ProductLookup({
	allowCreate,
	currentProductId,
	onChange,
	ownerId,
	ownerName,
	products,
	value,
}: {
	allowCreate: boolean;
	currentProductId?: string;
	onChange: (choice: ProductChoice | null) => void;
	ownerId: string | undefined;
	ownerName: (id: string | undefined) => string;
	products: DiaperProduct[];
	value: ProductChoice | null;
}) {
	const inputId = useId();
	const hintId = useId();
	const [input, setInput] = useState(value ? choiceName(value) : '');
	const query =
		value && choiceName(value) === input ? '' : normalizeProductName(input);
	const matchingProducts = products.filter((product) => {
		if (product.id !== currentProductId && product.profileId !== ownerId)
			return false;
		if (!query) return isPurchaseProduct(product, ownerId, currentProductId);
		const name = normalizeProductName(product.name);
		return name === query || (!product.archived && matchesName(name, query));
	});
	const items: ProductChoice[] = matchingProducts.map((product) => ({
		kind: 'existing',
		product,
	}));
	if (allowCreate && query && !hasDuplicateName(products, input, ownerId)) {
		items.push({ kind: 'new', name: cleanProductName(input) });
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
						aria-describedby={hintId}
						className="h-11 pr-11"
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
						<Combobox.Popup className="max-h-(--available-height) overflow-auto rounded-md border bg-popover text-sm text-popover-foreground shadow-sm">
							<Combobox.Empty className="px-3 py-2 empty:hidden">
								<fbt desc="Empty results in the disposable diaper product lookup">
									No matching disposable products.
								</fbt>
							</Combobox.Empty>
							<Combobox.List className="divide-y">
								{(choice: ProductChoice) => (
									<Combobox.Item
										className="flex min-h-11 cursor-default flex-col justify-center px-3 py-2 outline-none data-highlighted:bg-muted data-disabled:cursor-not-allowed data-disabled:text-muted-foreground"
										disabled={
											choice.kind === 'existing' &&
											!isPurchaseProduct(
												choice.product,
												ownerId,
												currentProductId,
											)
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
												<span className="text-xs text-muted-foreground">
													{ownerName(choice.product.profileId)}{' '}
												</span>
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
													<fbt desc="Description of the diaper product that will be created on purchase save">
														Disposable for{' '}
														<fbt:param name="owner">
															{ownerName(ownerId)}
														</fbt:param>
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
			<p className="text-sm text-muted-foreground" id={hintId}>
				{value?.kind === 'new' ? (
					<fbt desc="Clarifies that a new disposable product is only created on saving the purchase">
						This disposable product will be created when you save.
					</fbt>
				) : allowCreate ? (
					<fbt desc="How to select or add a diaper product in a purchase editor">
						Choose a disposable product or type a new name. Set reusable costs
						in Products.
					</fbt>
				) : (
					<fbt desc="Explains that correcting the product of a diaper purchase does not alter diaper changes">
						Choose a disposable product for this profile. Diaper changes won’t
						be edited.
					</fbt>
				)}
			</p>
		</div>
	);
}
