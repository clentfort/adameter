import type { ReactNode } from 'react';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface DeleteEntryDialogProps {
	/** Replaces the default question, e.g. to name what else is deleted. */
	description?: ReactNode;
	entry: string;
	onClose: () => void;
	onDelete: (id: string) => void;
}

/**
 * Confirmation dialog for entry deletion that automatically calls onClose after onDelete.
 */
export default function DeleteEntryDialog({
	description,
	entry,
	onClose,
	onDelete,
}: DeleteEntryDialogProps) {
	const handleDeleteConfirm = () => {
		onDelete(entry);
		onClose();
	};

	return (
		<AlertDialog onOpenChange={(open) => !open && onClose()} open={true}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						<fbt desc="Title for a dialog asking the user to confirm deletion of a feeding session">
							Delete Entry
						</fbt>
					</AlertDialogTitle>
					<AlertDialogDescription>
						{description ?? (
							<fbt desc="Description for a dialog asking the user to confirm deletion of a feeding session">
								Do you really want to delete this entry? This action cannot be
								undone.
							</fbt>
						)}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>
						<fbt common>Cancel</fbt>
					</AlertDialogCancel>
					<AlertDialogAction onClick={handleDeleteConfirm}>
						<fbt common>Delete</fbt>
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
