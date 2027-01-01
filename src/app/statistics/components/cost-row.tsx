import type { ReactNode } from 'react';
import { cn } from 'cn';

export default function CostRow({
	className,
	label,
	value,
}: {
	className?: string;
	label: ReactNode;
	value: ReactNode;
}) {
	return (
		<div
			className={cn(
				'flex items-baseline justify-between gap-4 text-sm',
				className,
			)}
		>
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="shrink-0 tabular-nums">{value}</dd>
		</div>
	);
}
