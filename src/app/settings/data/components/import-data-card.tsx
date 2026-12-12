'use client';

import { fbt } from 'fbtee';
import { ChangeEvent, useState } from 'react';
import { useStore } from 'tinybase/ui-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import {
	importZipIntoStore,
	NewerBackupError,
} from '@/utils/data-transfer/import';

export function ImportDataCard() {
	const store = useStore()!;
	const { toast } = useToast();
	const [isBusy, setIsBusy] = useState(false);

	const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		if (!file) {
			return;
		}

		setIsBusy(true);
		try {
			await importZipIntoStore(store, file);
			toast.success(
				fbt('Data imported successfully.', 'Import success message'),
			);
		} catch (error) {
			if (error instanceof NewerBackupError) {
				toast.error(
					fbt(
						'This backup was made with a newer version of AdaMeter. Reload the app to update it, then try again.',
						'Import error message when the backup comes from a newer app version',
					),
				);
				return;
			}
			toast.error(fbt('Failed to import data.', 'Import error message'));
		} finally {
			setIsBusy(false);
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<fbt desc="Import data card title">Import Data</fbt>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="mb-4 text-sm">
					<fbt desc="Import data description">
						Import data from a ZIP file containing CSVs.
					</fbt>
				</p>
				<Input
					accept=".zip"
					disabled={isBusy}
					onChange={handleImport}
					type="file"
				/>
			</CardContent>
		</Card>
	);
}
