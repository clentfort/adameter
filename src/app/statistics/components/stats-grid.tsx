import type { ReactNode } from 'react';
import { cn } from 'cn';

/** Two columns of cards. A card left alone in the last row takes its width. */
export default function StatsGrid({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn('grid grid-cols-2 gap-4 *:odd:last:col-span-2', className)}
		>
			{children}
		</div>
	);
}
