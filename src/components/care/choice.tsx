import type { ReactNode } from 'react';
import { cn } from 'cn';
import { useId } from 'react';
import styles from './care.module.css';

export type Tone =
	| 'both'
	| 'bottle'
	| 'dry'
	| 'left'
	| 'neutral'
	| 'potty'
	| 'right'
	| 'stool'
	| 'urine';

/** A row of visible options where exactly one applies. */
export function ChoiceGroup<T extends string>({
	disabled,
	legend,
	onChange,
	options,
	value,
}: {
	disabled?: boolean;
	legend: ReactNode;
	onChange: (value: T) => void;
	options: {
		label: ReactNode;
		testId?: string;
		tone?: Tone;
		value: T;
	}[];
	value: T | undefined;
}) {
	const name = useId();
	return (
		<fieldset className="min-w-0 space-y-1.5" disabled={disabled}>
			<legend className="text-sm font-medium">{legend}</legend>
			<div className="grid auto-cols-fr grid-flow-col gap-2">
				{options.map((option) => (
					<label
						className={cn(styles.choice, styles[option.tone ?? 'neutral'])}
						key={option.value}
					>
						<input
							checked={option.value === value}
							data-testid={option.testId}
							name={name}
							onChange={() => onChange(option.value)}
							type="radio"
						/>
						<span className="min-w-0 wrap-anywhere">{option.label}</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}

/** An option that can be on or off by itself. */
export function ChoiceToggle({
	children,
	className,
	label,
	onToggle,
	pressed,
	testId,
	tone = 'neutral',
}: {
	children: ReactNode;
	className?: string;
	label?: string;
	onToggle: () => void;
	pressed: boolean;
	testId?: string;
	tone?: Tone;
}) {
	return (
		<button
			aria-label={label}
			aria-pressed={pressed}
			className={cn(styles.choice, styles[tone], className)}
			data-testid={testId}
			onClick={onToggle}
			type="button"
		>
			{children}
		</button>
	);
}
