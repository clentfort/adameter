import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import TeethingProgress from './teething-progress';

interface TeethingDialogProps {
	onClose: () => void;
	preview?: boolean;
}

export default function TeethingDialog({
	onClose,
	preview,
}: TeethingDialogProps) {
	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open={true}>
			<DialogContent className="sm:max-w-[500px]">
				<DialogHeader>
					<DialogTitle>
						<fbt desc="Title for the Teething Progress Dialog">
							Teething Progress
						</fbt>
					</DialogTitle>
				</DialogHeader>
				<TeethingProgress preview={preview} />
			</DialogContent>
		</Dialog>
	);
}
