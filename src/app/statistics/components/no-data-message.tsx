import type { ReactNode } from 'react';

export default function NoDataMessage({ children }: { children: ReactNode }) {
	return (
		<div
			className="py-8 text-center text-muted-foreground"
			data-testid="no-data-message"
		>
			{children}
		</div>
	);
}
