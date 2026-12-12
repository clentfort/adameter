'use client';

import { fbs, fbt } from 'fbtee';
import { useContext, useState } from 'react';
import { useStore } from 'tinybase/ui-react';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { DataSynchronizationContext } from '@/contexts/data-synchronization-context';
import { backupAndClearLocalStore } from '@/lib/tinybase-sync/factory-reset';
import { exportStoreAsZip } from '@/utils/data-transfer/export';

type ResetState =
	{ status: 'closed' } | { input: string; status: 'confirming' | 'resetting' };

export function FactoryResetCard() {
	const store = useStore()!;
	const { leaveRoom } = useContext(DataSynchronizationContext);
	const { toast } = useToast();
	const [reset, setReset] = useState<ResetState>({ status: 'closed' });
	const isBusy = reset.status === 'resetting';
	const canReset =
		reset.status === 'confirming' &&
		reset.input.toLowerCase() === fbs('delete', 'Confirmation word for reset');

	const handleFactoryReset = async () => {
		if (!canReset) return;
		setReset({ ...reset, status: 'resetting' });
		try {
			await exportStoreAsZip(store);
			leaveRoom();
			await backupAndClearLocalStore(store);
			toast.success(
				fbt('App reset successfully.', 'Success message for factory reset'),
			);
			setReset({ status: 'closed' });
			window.location.reload();
		} catch {
			toast.error(
				fbt('Failed to reset app.', 'Error message for factory reset failure'),
			);
			setReset(reset);
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<fbt desc="Factory reset card title">Factory Reset</fbt>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="mb-4 text-sm">
					<fbt desc="Factory reset description">
						Clear all local data and disconnect from any shared room. This
						action cannot be undone.
					</fbt>
				</p>
				<Button
					disabled={isBusy}
					onClick={() => setReset({ input: '', status: 'confirming' })}
					variant="destructive"
				>
					{isBusy ? (
						<fbt desc="Resetting button text">Resetting...</fbt>
					) : (
						<fbt desc="Reset button text">Factory Reset</fbt>
					)}
				</Button>

				<AlertDialog
					onOpenChange={(open) => {
						if (!open && !isBusy) setReset({ status: 'closed' });
					}}
					open={reset.status !== 'closed'}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>
								<fbt desc="Title for factory reset confirmation dialog">
									Are you absolutely sure?
								</fbt>
							</AlertDialogTitle>
							<AlertDialogDescription>
								<div className="space-y-4">
									<p>
										<fbt desc="Warning message for factory reset">
											This action will permanently delete all your local data
											and disconnect you from any shared room.
										</fbt>
									</p>
									<div className="space-y-2">
										<Label htmlFor="reset-confirmation">
											<fbt desc="Instruction to type a word to confirm reset">
												Please type{' '}
												<fbt:param name="confirmationWord">
													<strong>delete</strong>
												</fbt:param>{' '}
												to confirm.
											</fbt>
										</Label>
										<Input
											disabled={isBusy}
											id="reset-confirmation"
											onChange={(e) =>
												setReset({
													input: e.target.value,
													status: 'confirming',
												})
											}
											placeholder={fbt(
												'Type "delete" here',
												'Placeholder for reset confirmation input',
											).toString()}
											value={reset.status === 'closed' ? '' : reset.input}
										/>
									</div>
								</div>
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={isBusy}>
								<fbt common={true}>Cancel</fbt>
							</AlertDialogCancel>
							<AlertDialogAction
								className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
								disabled={!canReset}
								onClick={handleFactoryReset}
							>
								<fbt desc="Button text to confirm factory reset">
									Delete everything
								</fbt>
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</CardContent>
		</Card>
	);
}
