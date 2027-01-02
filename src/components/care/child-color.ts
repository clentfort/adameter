import type { CSSProperties } from 'react';

/** Exposes a profile's stored color class as `--child` for the preview styles. */
export function childColor(color?: string): CSSProperties {
	const token = /^bg-([a-z]+-\d+)$/.exec(color ?? '')?.[1] ?? 'slate-500';
	return {
		'--child': `var(--color-${token}, var(--color-slate-500))`,
	} as CSSProperties;
}
