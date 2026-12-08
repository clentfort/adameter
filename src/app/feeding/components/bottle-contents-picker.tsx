import type { BottleContents } from '@/types/feeding';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

const OPTIONS = ['breastMilk', 'formula', 'mixed'] as const;

function OptionLabel({ contents }: { contents: (typeof OPTIONS)[number] }) {
	switch (contents) {
		case 'breastMilk': {
			return (
				<fbt desc="Option for what a bottle contained: pumped breast milk">
					Breast milk
				</fbt>
			);
		}
		case 'formula': {
			return (
				<fbt desc="Option for what a bottle contained: formula">Formula</fbt>
			);
		}
		case 'mixed': {
			return (
				<fbt desc="Option for what a bottle contained: breast milk mixed with formula">
					Mixed
				</fbt>
			);
		}
	}
}

interface BottleContentsPickerProps {
	onChange: (contents: BottleContents) => void;
	value: BottleContents;
}

/**
 * Picking what was in a bottle is optional, so tapping the selected option
 * again clears it.
 */
export default function BottleContentsPicker({
	onChange,
	value,
}: BottleContentsPickerProps) {
	return (
		<div className="grid grid-cols-3 gap-2">
			{OPTIONS.map((contents) => {
				const isSelected = value === contents;
				return (
					<Button
						aria-pressed={isSelected}
						className={cn(
							'h-11 rounded-full',
							isSelected &&
								'border-bottle bg-bottle/10 text-bottle-dark hover:bg-bottle/20',
						)}
						key={contents}
						onClick={() => onChange(isSelected ? 'unspecified' : contents)}
						type="button"
						variant="outline"
					>
						<OptionLabel contents={contents} />
					</Button>
				);
			})}
		</div>
	);
}
