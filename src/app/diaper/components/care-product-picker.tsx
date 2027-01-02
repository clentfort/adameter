import type { DiaperProduct } from '@/types/diaper';
import type { DiaperProductUse } from './diaper-product-shortlist';
import { Combobox } from '@base-ui/react/combobox';
import { fbs } from 'fbtee';
import { ChevronDown, Search } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useStore, useTable } from 'tinybase/ui-react';
import {
	matchesProductName,
	readEntities,
} from '@/app/settings/diapers/diaper-settings-data';
import { ChoiceToggle } from '@/components/care/choice';
import { Input } from '@/components/ui/input';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { diaperProductSchema } from '@/types/diaper';
import { getDiaperProductShortlist } from './diaper-product-shortlist';

/**
 * Picks from the household's diapers. What this child wore lately is one tap
 * away; leftovers, shared cloth and the next size are behind "Other". Nothing
 * belongs to a child: whatever gets logged joins that child's shortlist.
 */
export function CareProductPicker({
	currentProductId,
	onChange,
	profileId,
	value,
}: {
	currentProductId?: string;
	onChange: (id: string) => void;
	profileId: string;
	value: string;
}) {
	const labelId = useId();
	const store = useStore()!;
	const productsTable = useTable(TABLE_IDS.DIAPER_PRODUCTS, store);
	const changesTable = useTable(TABLE_IDS.DIAPER_CHANGES, store);
	const [browsing, setBrowsing] = useState(false);

	const products = useMemo(
		() =>
			readEntities(diaperProductSchema, productsTable).sort((a, b) =>
				a.name.localeCompare(b.name),
			),
		[productsTable],
	);
	const uses = useMemo(
		() =>
			Object.values(changesTable).flatMap((row): DiaperProductUse[] =>
				typeof row.diaperProductId === 'string' &&
				row.diaperProductId &&
				typeof row.timestamp === 'string'
					? [
							{
								productId: row.diaperProductId,
								profileId:
									typeof row.profileId === 'string' ? row.profileId : undefined,
								timestamp: row.timestamp,
							},
						]
					: [],
			),
		[changesTable],
	);
	const { rest, shortlist } = useMemo(
		() =>
			getDiaperProductShortlist({
				childId: profileId,
				keepIds: [value || undefined, currentProductId],
				products,
				uses,
			}),
		[currentProductId, products, profileId, uses, value],
	);

	if (products.length === 0) return null;

	return (
		<div aria-labelledby={labelId} className="min-w-0 space-y-1.5" role="group">
			<p className="text-sm font-medium" id={labelId}>
				<fbt desc="Label on a select that allows the user to pick a diaper product">
					Product
				</fbt>
			</p>
			{browsing ? (
				<ProductSearch
					onClose={() => setBrowsing(false)}
					onSelect={(id) => {
						onChange(id);
						setBrowsing(false);
					}}
					products={[...shortlist, ...rest]}
				/>
			) : (
				<div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none]">
					{shortlist.map((product) => (
						<ChoiceToggle
							className="max-w-64 shrink-0"
							key={product.id}
							onToggle={() => onChange(product.id === value ? '' : product.id)}
							pressed={product.id === value}
						>
							{product.name}
						</ChoiceToggle>
					))}
					{rest.length > 0 && (
						<button
							className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-3 font-medium text-muted-foreground"
							onClick={() => setBrowsing(true)}
							type="button"
						>
							<fbt desc="Button that opens all household diaper products while logging a diaper change">
								Other
							</fbt>
							<ChevronDown aria-hidden="true" className="size-4" />
						</button>
					)}
				</div>
			)}
		</div>
	);
}

function ProductSearch({
	onClose,
	onSelect,
	products,
}: {
	onClose: () => void;
	onSelect: (id: string) => void;
	products: DiaperProduct[];
}) {
	const [query, setQuery] = useState('');
	const matches = query.trim()
		? products.filter((product) => matchesProductName(product.name, query))
		: products;

	return (
		<Combobox.Root<DiaperProduct>
			defaultOpen
			filter={null}
			inputValue={query}
			items={matches}
			itemToStringLabel={(product) => product.name}
			onInputValueChange={(next, { reason }) => {
				if (reason === 'input-change' || reason === 'input-clear')
					setQuery(next);
			}}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			onValueChange={(product) => {
				if (product) onSelect(product.id);
			}}
			value={null}
		>
			<Combobox.InputGroup className="relative">
				<Search
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Combobox.Input
					aria-label={fbs(
						'Search diaper products',
						'Accessible label of the search field for all household diaper products',
					)}
					className="h-11 rounded-xl pl-9"
					placeholder={fbs(
						'Search',
						'Placeholder of the search field for all household diaper products',
					)}
					render={<Input />}
				/>
			</Combobox.InputGroup>
			<Combobox.Portal>
				<Combobox.Positioner
					align="start"
					className="z-[60] w-(--anchor-width)"
					sideOffset={4}
				>
					<Combobox.Popup className="max-h-[min(16rem,var(--available-height))] overflow-auto rounded-xl bg-popover py-1 text-base text-popover-foreground shadow-lg ring-1 ring-foreground/10">
						<Combobox.Empty className="px-4 py-3 text-sm empty:hidden">
							<fbt desc="Empty results when searching household diaper products while logging a diaper change">
								No matching products. Add new products in Diaper supplies.
							</fbt>
						</Combobox.Empty>
						<Combobox.List>
							{(product: DiaperProduct) => (
								<Combobox.Item
									className="flex min-h-11 cursor-default items-center px-4 py-2 outline-none data-highlighted:bg-muted"
									key={product.id}
									value={product}
								>
									<span className="wrap-anywhere">{product.name}</span>
								</Combobox.Item>
							)}
						</Combobox.List>
					</Combobox.Popup>
				</Combobox.Positioner>
			</Combobox.Portal>
		</Combobox.Root>
	);
}
