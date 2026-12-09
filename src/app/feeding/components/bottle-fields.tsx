import type { UseFormRegisterReturn } from 'react-hook-form';
import type { BottleContents } from '@/types/feeding';
import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useBottleAmount } from '../hooks/use-bottle-amount';

const CONTENTS_OPTIONS = ['breastMilk', 'formula'] as const;

export type PickableBottleContents = (typeof CONTENTS_OPTIONS)[number];

export function isPickableBottleContents(
	contents: BottleContents | undefined,
): contents is PickableBottleContents {
	return CONTENTS_OPTIONS.some((option) => option === contents);
}

function ContentsLabel({ contents }: { contents: PickableBottleContents }) {
	return contents === 'breastMilk' ? (
		<fbt desc="Option for what a bottle contained: pumped breast milk">
			Breast milk
		</fbt>
	) : (
		<fbt desc="Option for what a bottle contained: formula">Formula</fbt>
	);
}

interface BottleFieldsProps {
	amount: UseFormRegisterReturn;
	contents: BottleContents | undefined;
	onContentsChange: (contents: PickableBottleContents) => void;
}

export default function BottleFields({
	amount,
	contents,
	onContentsChange,
}: BottleFieldsProps) {
	const id = useId();
	const bottleAmount = useBottleAmount();

	return (
		<>
			<div className="space-y-2">
				<Label>
					<fbt desc="Label for a radio group to choose what a bottle contained">
						Contents
					</fbt>
				</Label>
				<RadioGroup
					className="flex gap-4"
					onValueChange={(value) => {
						if (isPickableBottleContents(value as BottleContents)) {
							onContentsChange(value as PickableBottleContents);
						}
					}}
					value={isPickableBottleContents(contents) ? contents : ''}
				>
					{CONTENTS_OPTIONS.map((option) => (
						<div className="flex items-center space-x-2" key={option}>
							<RadioGroupItem
								data-testid={`${option}-radio`}
								id={`${id}-${option}`}
								value={option}
							/>
							<Label htmlFor={`${id}-${option}`}>
								<ContentsLabel contents={option} />
							</Label>
						</div>
					))}
				</RadioGroup>
			</div>

			<div className="space-y-2">
				<Label htmlFor={`${id}-amount`}>
					{bottleAmount.isImperial ? (
						<fbt desc="Label for an input of how much a baby drank from a bottle in fluid ounces">
							Amount drunk (fl oz)
						</fbt>
					) : (
						<fbt desc="Label for an input of how much a baby drank from a bottle in millilitres">
							Amount drunk (ml)
						</fbt>
					)}
				</Label>
				<Input
					id={`${id}-amount`}
					inputMode="decimal"
					min="0"
					step={bottleAmount.isImperial ? '0.1' : '1'}
					type="number"
					{...amount}
				/>
			</div>
		</>
	);
}
