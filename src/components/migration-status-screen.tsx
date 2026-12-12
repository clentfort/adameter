'use client';

import type { Store } from 'tinybase';
import { AlertTriangle, Download, RefreshCcw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { exportStoreAsZip } from '@/utils/data-transfer/export';

function reloadApp() {
	window.location.reload();
}

function FullScreenMessage({ children }: { children: React.ReactNode }) {
	return (
		<div
			className="bg-background fixed inset-0 z-[9999] flex flex-col items-center justify-center space-y-6 p-6 text-center"
			role="alert"
		>
			<div className="bg-destructive/10 text-destructive flex h-20 w-20 items-center justify-center rounded-full">
				<AlertTriangle className="h-10 w-10" />
			</div>
			{children}
		</div>
	);
}

/** Shown when a data migration failed. The data was left as it was. */
export function MigrationFailedScreen({ store }: { store: Store }) {
	const [downloadFailed, setDownloadFailed] = useState(false);

	const download = async () => {
		try {
			await exportStoreAsZip(store);
			setDownloadFailed(false);
		} catch (error) {
			logger.error('Failed to export data after a failed migration:', error);
			setDownloadFailed(true);
		}
	};

	return (
		<FullScreenMessage>
			<div className="max-w-sm space-y-2">
				<h2 className="text-2xl font-bold tracking-tight">
					<fbt desc="Title shown when updating the stored data to a new app version failed">
						Your data could not be updated
					</fbt>
				</h2>
				<p className="text-muted-foreground">
					<fbt desc="Explains that a failed data update did not change any data">
						This app version needs to update your data, but the update failed.
						Your data was not changed. Try again, or download your data to keep
						a copy.
					</fbt>
				</p>
				{downloadFailed && (
					<p className="text-destructive text-sm">
						<fbt desc="Shown when downloading data after a failed data update did not work">
							The download failed.
						</fbt>
					</p>
				)}
			</div>
			<div className="flex flex-col gap-2 sm:flex-row">
				<Button className="gap-2" onClick={reloadApp}>
					<RefreshCcw className="h-4 w-4" />
					<fbt desc="Button to retry the data update by reloading the app">
						Try again
					</fbt>
				</Button>
				<Button className="gap-2" onClick={download} variant="outline">
					<Download className="h-4 w-4" />
					<fbt desc="Button to download all data after a failed data update">
						Download data
					</fbt>
				</Button>
			</div>
		</FullScreenMessage>
	);
}

/** Shown when the data was written by a newer app version than this one. */
export function UpdateRequiredScreen() {
	return (
		<FullScreenMessage>
			<div className="max-w-sm space-y-2">
				<h2 className="text-2xl font-bold tracking-tight">
					<fbt desc="Title shown when the data was saved by a newer app version">
						Update required
					</fbt>
				</h2>
				<p className="text-muted-foreground">
					<fbt desc="Explains that this app version is too old for the stored data">
						Your data was saved by a newer version of AdaMeter. Reload the app
						to get the latest version. Your data stays safe until then.
					</fbt>
				</p>
			</div>
			<Button className="gap-2" onClick={reloadApp}>
				<RefreshCcw className="h-4 w-4" />
				<fbt desc="Button to reload the app to get the latest version">
					Reload app
				</fbt>
			</Button>
		</FullScreenMessage>
	);
}

export function RoomLoadFailedScreen() {
	return (
		<FullScreenMessage>
			<h2 className="text-2xl font-bold tracking-tight">
				<fbt desc="Error when loading the shared room on startup">
					Could not load the shared room.
				</fbt>
			</h2>
			<Button className="gap-2" onClick={reloadApp}>
				<RefreshCcw className="h-4 w-4" />
				<fbt desc="Try again button">Try again</fbt>
			</Button>
		</FullScreenMessage>
	);
}
