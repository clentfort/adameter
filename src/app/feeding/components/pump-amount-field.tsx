import type { UseFormRegisterReturn } from 'react-hook-form';
import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useBottleAmount } from '../hooks/use-bottle-amount';

export default function PumpAmountField({
	amount,
}: {
	amount: UseFormRegisterReturn;
}) {
	const id = useId();
	const { isImperial } = useBottleAmount();

	return (
		<div className="space-y-2">
			<Label htmlFor={id}>
				{isImperial ? (
					<fbt desc="Label for an input of how much breast milk was pumped in fluid ounces">
						Amount pumped (fl oz)
					</fbt>
				) : (
					<fbt desc="Label for an input of how much breast milk was pumped in millilitres">
						Amount pumped (ml)
					</fbt>
				)}
			</Label>
			<Input
				data-testid="pump-amount"
				id={id}
				inputMode="decimal"
				min="0"
				step={isImperial ? '0.1' : '1'}
				type="number"
				{...amount}
			/>
		</div>
	);
}
