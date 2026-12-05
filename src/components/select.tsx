'use client';

import type { ReactNode } from 'react';
import { Select as SelectPrimitive } from '@base-ui/react/select';
import { Children, isValidElement, useMemo } from 'react';
import { SelectItem } from '@/components/ui/select';

export {
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectScrollDownButton,
	SelectScrollUpButton,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';

type SelectChildProps = {
	children?: ReactNode;
	value?: unknown;
};

type SelectItemDescriptor = {
	label: ReactNode;
	value: unknown;
};

function getItemsFromChildren(children: ReactNode): SelectItemDescriptor[] {
	const items: SelectItemDescriptor[] = [];

	Children.forEach(children, (child) => {
		if (!isValidElement<SelectChildProps>(child)) {
			return;
		}

		if (child.type === SelectItem) {
			items.push({
				label: child.props.children,
				value: child.props.value,
			});
			return;
		}

		if (child.props.children) {
			items.push(...getItemsFromChildren(child.props.children));
		}
	});

	return items;
}

/**
 * Wraps the shadcn Select so `SelectValue` renders the selected item's label
 * instead of its raw value. Base UI needs `items` on the root for that; this
 * derives them from the `SelectItem` children when none are passed.
 */
export function Select<Value, Multiple extends boolean | undefined = false>({
	children,
	items: providedItems,
	...props
}: SelectPrimitive.Root.Props<Value, Multiple>) {
	const extractedItems = useMemo<
		SelectPrimitive.Root.Props<Value, Multiple>['items']
	>(
		() =>
			providedItems
				? undefined
				: (getItemsFromChildren(children) as SelectPrimitive.Root.Props<
						Value,
						Multiple
					>['items']),
		[children, providedItems],
	);

	return (
		<SelectPrimitive.Root<Value, Multiple>
			items={providedItems ?? extractedItems}
			{...props}
		>
			{children}
		</SelectPrimitive.Root>
	);
}
