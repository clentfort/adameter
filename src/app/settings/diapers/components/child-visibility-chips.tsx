'use client';

import { cn } from 'cn';
import { fbs } from 'fbtee';
import { Eye, EyeOff } from 'lucide-react';
import { useDiaperProductVisibility } from '@/hooks/use-diaper-product-visibility';
import { useProfilesSnapshot } from '@/hooks/use-profile';

interface ChildVisibilityChipsProps {
	productId: string;
	productName: string;
}

/** Toggles for which children a household product is offered. */
export default function ChildVisibilityChips({
	productId,
	productName,
}: ChildVisibilityChipsProps) {
	const profiles = useProfilesSnapshot();
	const { isHidden, setHidden } = useDiaperProductVisibility();

	const diaperChildren = profiles.filter((profile) => profile.trackDiapers);
	const isHiddenForAnyone = diaperChildren.some((child) =>
		isHidden(child.id, productId),
	);

	// Nothing to choose for one child, unless a product has to be shown again.
	if (diaperChildren.length < 2 && !isHiddenForAnyone) return null;

	return (
		<div
			aria-label={fbs(
				'Show ' + fbs.param('productName', productName) + ' for',
				'Accessible label for the toggles that choose which children a diaper product is shown for',
			)}
			className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3"
			role="group"
		>
			<span className="text-xs text-muted-foreground">
				<fbt desc="Label for the toggles that choose which children a diaper product is shown for">
					Show for
				</fbt>
			</span>
			{diaperChildren.map((child) => {
				const isVisible = !isHidden(child.id, productId);
				const Icon = isVisible ? Eye : EyeOff;
				return (
					<button
						aria-pressed={isVisible}
						className={cn(
							'flex h-9 max-w-40 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
							isVisible
								? 'bg-secondary text-secondary-foreground'
								: 'border-dashed text-muted-foreground',
						)}
						key={child.id}
						onClick={() => setHidden(child.id, productId, isVisible)}
						type="button"
					>
						<Icon aria-hidden className="size-3.5 shrink-0" />
						<span className="truncate">
							{child.name || (
								<fbt desc="Name shown for a child without a name">
									Unnamed child
								</fbt>
							)}
						</span>
					</button>
				);
			})}
		</div>
	);
}
