import type { UseFormRegisterReturn } from 'react-hook-form';
import type { PumpingSide } from '@/types/pumping';
import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { pumpsLeft, pumpsRight } from '@/types/pumping';
import { useBottleAmount } from '../hooks/use-bottle-amount';

interface PumpAmountFieldsProps {
	amountLeft: UseFormRegisterReturn;
	amountRight: UseFormRegisterReturn;
	side: PumpingSide;
}

export default function PumpAmountFields({
	amountLeft,
	amountRight,
	side,
}: PumpAmountFieldsProps) {
	const id = useId();
	const { isImperial } = useBottleAmount();
	const inputProps = {
		inputMode: 'decimal',
		min: '0',
		step: isImperial ? '0.1' : '1',
		type: 'number',
	} as const;

	return (
		<div className="grid grid-cols-2 gap-4">
			{pumpsLeft(side) && (
				<div className="space-y-2">
					<Label htmlFor={`${id}-left`}>
						{isImperial ? (
							<fbt desc="Label for an input of how much milk was pumped from the left breast in fluid ounces">
								Left (fl oz)
							</fbt>
						) : (
							<fbt desc="Label for an input of how much milk was pumped from the left breast in millilitres">
								Left (ml)
							</fbt>
						)}
					</Label>
					<Input
						data-testid="pump-amount-left"
						id={`${id}-left`}
						{...inputProps}
						{...amountLeft}
					/>
				</div>
			)}
			{pumpsRight(side) && (
				<div className="space-y-2">
					<Label htmlFor={`${id}-right`}>
						{isImperial ? (
							<fbt desc="Label for an input of how much milk was pumped from the right breast in fluid ounces">
								Right (fl oz)
							</fbt>
						) : (
							<fbt desc="Label for an input of how much milk was pumped from the right breast in millilitres">
								Right (ml)
							</fbt>
						)}
					</Label>
					<Input
						data-testid="pump-amount-right"
						id={`${id}-right`}
						{...inputProps}
						{...amountRight}
					/>
				</div>
			)}
		</div>
	);
}
