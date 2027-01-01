'use client';

import type { Store } from 'tinybase';
import { fbt } from 'fbtee';
import { useEffect, useState } from 'react';
import { useStore } from 'tinybase/ui-react';
import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { downloadBackup } from '@/lib/backup';
import {
	isBackupDue,
	readBackupReminderState,
	SYNC_SERVER_MOVE_NOTICE_UNTIL,
	writeBackupReminderState,
} from '@/lib/backup-reminder';
import { logger } from '@/lib/logger';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';

// Profiles and statistics settings are not tracked entries.
function hasTrackedEntries(store: Store) {
	return Object.values(TABLE_IDS).some(
		(tableId) =>
			tableId !== TABLE_IDS.PROFILES &&
			tableId !== TABLE_IDS.STATISTICS_EXCLUSIONS &&
			store.getRowCount(tableId) > 0,
	);
}

type Reminder =
	| { status: 'closed' }
	| { status: 'automatic' }
	| { mode: 'ask' | 'auto'; status: 'asking' | 'downloading' };

/**
 * Asks once a week to download a local backup, or downloads it automatically
 * when the user chose so. Can be switched off in the data settings.
 */
export function BackupReminder() {
	const store = useStore()!;
	const { toast } = useToast();
	const [reminder, setReminder] = useState<Reminder>({ status: 'closed' });
	const isExporting = reminder.status === 'downloading';

	useEffect(() => {
		const state = readBackupReminderState();
		if (!isBackupDue(state) || !hasTrackedEntries(store)) return;
		setReminder(
			state.mode === 'auto'
				? { status: 'automatic' }
				: { mode: 'ask', status: 'asking' },
		);
	}, [store]);

	useEffect(() => {
		if (reminder.status !== 'automatic' && reminder.status !== 'downloading')
			return;
		const automatic = reminder.status === 'automatic';
		void downloadBackup(store)
			.then(() => {
				if (automatic) {
					toast.success(
						fbt(
							'Your weekly backup was downloaded.',
							'Toast shown after the automatic weekly backup was downloaded',
						),
					);
				} else {
					writeBackupReminderState({ mode: reminder.mode });
				}
				setReminder({ status: 'closed' });
			})
			.catch((error: unknown) => {
				logger.error('Backup download failed:', error);
				if (!automatic)
					toast.error(fbt('Failed to export data.', 'Export error message'));
				setReminder({
					mode: automatic ? 'ask' : reminder.mode,
					status: 'asking',
				});
			});
	}, [reminder, store, toast]);

	const handlePostpone = () => {
		writeBackupReminderState({ lastPromptAt: Date.now() });
		setReminder({ status: 'closed' });
	};

	const handleOptOut = () => {
		writeBackupReminderState({ mode: 'off' });
		setReminder({ status: 'closed' });
		toast.info(
			fbt(
				'Backup reminders are off. You can turn them back on in Settings > Data Management.',
				'Toast shown after the user switched off backup reminders',
			),
		);
	};

	const showServerMoveNotice = new Date() < SYNC_SERVER_MOVE_NOTICE_UNTIL;

	return (
		<AlertDialog
			onOpenChange={(open) => {
				if (!open && reminder.status === 'asking') {
					handlePostpone();
				}
			}}
			open={reminder.status === 'asking' || isExporting}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						<fbt desc="Title of the weekly backup reminder dialog">
							Back up your data
						</fbt>
					</AlertDialogTitle>
					<AlertDialogDescription>
						<span className="block space-y-2">
							{showServerMoveNotice && (
								<span className="block font-medium text-foreground">
									<fbt desc="Notice in the backup reminder that the sync server was replaced">
										We have moved to a new sync server. Your data is being
										transferred automatically, but please download a backup now
										to be safe.
									</fbt>
								</span>
							)}
							<span className="block">
								<fbt desc="Explanation in the weekly backup reminder dialog">
									Your entries live on your devices. Download a backup regularly
									so nothing is lost if a device is lost or its storage is
									cleared.
								</fbt>
							</span>
						</span>
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="flex items-center gap-2">
					<Checkbox
						checked={'mode' in reminder && reminder.mode === 'auto'}
						disabled={isExporting}
						id="backup-reminder-auto"
						onCheckedChange={(checked) =>
							setReminder({ mode: checked ? 'auto' : 'ask', status: 'asking' })
						}
					/>
					<Label htmlFor="backup-reminder-auto">
						<fbt desc="Checkbox label to download the weekly backup without asking">
							Download automatically every week
						</fbt>
					</Label>
				</div>
				<AlertDialogFooter>
					<Button
						data-testid="backup-reminder-opt-out"
						disabled={isExporting}
						onClick={handleOptOut}
						variant="ghost"
					>
						<fbt desc="Button to stop showing backup reminders">
							Don&apos;t remind me
						</fbt>
					</Button>
					<Button
						data-testid="backup-reminder-postpone"
						disabled={isExporting}
						onClick={handlePostpone}
						variant="outline"
					>
						<fbt desc="Button to postpone the backup reminder by one week">
							Next week
						</fbt>
					</Button>
					<Button
						data-testid="backup-reminder-download"
						disabled={isExporting}
						onClick={() => {
							if (reminder.status === 'asking')
								setReminder({ ...reminder, status: 'downloading' });
						}}
					>
						<fbt desc="Button to download a backup from the backup reminder">
							Download backup
						</fbt>
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
