import type { PumpingSide } from '@/types/pumping';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import PumpingSideLabel from './pumping-side-label';

const SIDE_BUTTON_CLASS_NAMES = {
	left: 'bg-left-breast hover:bg-left-breast-dark',
	right: 'bg-right-breast hover:bg-right-breast-dark',
} as const;

interface PumpStartDialogProps {
	nextBreast: 'left' | 'right';
	onClose: () => void;
	onStart: (side: PumpingSide) => void;
}

export default function PumpStartDialog({
	nextBreast,
	onClose,
	onStart,
}: PumpStartDialogProps) {
	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open={true}>
			<DialogContent className="sm:max-w-[425px]">
				<DialogHeader>
					<DialogTitle>
						<fbt desc="Title of the dialog to pick which breast to pump">
							Pump
						</fbt>
					</DialogTitle>
				</DialogHeader>
				<div className="grid gap-4 pt-2">
					<div className="grid grid-cols-2 gap-4">
						{(['left', 'right'] as const).map((side) => (
							<div className="relative" key={side}>
								<Button
									className={`w-full h-20 text-lg text-white ${SIDE_BUTTON_CLASS_NAMES[side]}`}
									data-testid={`pump-${side}-button`}
									onClick={() => onStart(side)}
									size="lg"
								>
									<PumpingSideLabel side={side} />
								</Button>
								{side === nextBreast && (
									<Badge
										className={`absolute -top-2 -right-2 text-white ${
											side === 'left'
												? 'bg-left-breast-dark'
												: 'bg-right-breast-dark'
										}`}
									>
										<fbt desc="Badge on a button that tells the user to use this breast next">
											Next
										</fbt>
									</Badge>
								)}
							</div>
						))}
					</div>
					<Button
						className="h-16 text-lg text-white bg-pump hover:bg-pump-dark"
						data-testid="pump-both-button"
						onClick={() => onStart('both')}
						size="lg"
					>
						<PumpingSideLabel side="both" />
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
