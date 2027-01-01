import type { ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';

interface EntityFormDialogProps<
	TFieldValues extends FieldValues = FieldValues,
	TTransformedValues extends FieldValues | undefined = undefined,
> {
	children: ReactNode;
	contentClassName?: string;
	footer?: ReactNode;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	form: UseFormReturn<TFieldValues, any, TTransformedValues>;
	onClose: () => void;
	onSave: (
		data: TTransformedValues extends undefined
			? TFieldValues
			: TTransformedValues,
		event?: React.BaseSyntheticEvent,
	) => Promise<void> | void;
	title: ReactNode;
}

export function EntityFormDialog<
	TFieldValues extends FieldValues = FieldValues,
	TTransformedValues extends FieldValues | undefined = undefined,
>({
	children,
	contentClassName,
	footer,
	form,
	onClose,
	onSave,
	title,
}: EntityFormDialogProps<TFieldValues, TTransformedValues>) {
	const { formState, handleSubmit } = form;

	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open={true}>
			<DialogContent className={cn('sm:max-w-[425px]', contentClassName)}>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
				</DialogHeader>
				<form
					onSubmit={(e) => {
						void handleSubmit((data, event) =>
							// eslint-disable-next-line @typescript-eslint/no-explicit-any
							onSave(data as unknown as any, event),
						)(e);
					}}
				>
					{children}
					{footer ?? (
						<DialogFooter className="mt-6">
							<Button onClick={onClose} type="button" variant="outline">
								<fbt common>Cancel</fbt>
							</Button>
							<Button
								data-testid="save-button"
								disabled={formState.isSubmitting}
								type="submit"
							>
								<fbt common>Save</fbt>
							</Button>
						</DialogFooter>
					)}
				</form>
			</DialogContent>
		</Dialog>
	);
}
