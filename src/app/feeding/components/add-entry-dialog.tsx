import type { CareDraftChild } from '@/app/diaper/components/care-draft-child';
import type { FeedingSession } from '@/types/feeding';
import type { PumpingSession } from '@/types/pumping';
import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import FeedingForm from './feeding-form';
import PumpingForm from './pumping-form';

type EntryKind = 'feeding' | 'pumping';

interface AddEntryDialogProps {
	defaultFeedingType: FeedingSession['type'];
	draft?: CareDraftChild;
	nextBreast: 'left' | 'right';
	onClose: () => void;
	onSaveFeeding: (session: FeedingSession) => void | boolean;
	onSavePumping: (session: PumpingSession) => void;
}

/**
 * Adds a past feed or pumping session from the history.
 */
export default function AddEntryDialog({
	defaultFeedingType,
	draft,
	nextBreast,
	onClose,
	onSaveFeeding,
	onSavePumping,
}: AddEntryDialogProps) {
	const [kind, setKind] = useState<EntryKind>('feeding');

	const header = (
		<Tabs onValueChange={(value) => setKind(value as EntryKind)} value={kind}>
			<TabsList className="w-full">
				<TabsTrigger data-testid="add-feeding-tab" value="feeding">
					{draft ? (
						<fbt desc="Tab to add either a breast or bottle feeding in the preview">
							Feeding
						</fbt>
					) : (
						<fbt desc="Tab in the dialog to add an entry, to add a feeding">
							Feeding
						</fbt>
					)}
				</TabsTrigger>
				<TabsTrigger data-testid="add-pumping-tab" value="pumping">
					<fbt desc="Tab in the dialog to add an entry, to add a pumping session">
						Pumping
					</fbt>
				</TabsTrigger>
			</TabsList>
		</Tabs>
	);

	if (kind === 'pumping') {
		return (
			<PumpingForm
				defaultSide={nextBreast}
				header={header}
				onClose={onClose}
				onSave={onSavePumping}
				preview={!!draft}
				title={
					<fbt desc="Title of the dialog to add a past pumping session">
						Add Pumping Entry
					</fbt>
				}
			/>
		);
	}

	return (
		<FeedingForm
			defaultType={defaultFeedingType}
			draft={draft}
			header={header}
			onClose={onClose}
			onSave={onSaveFeeding}
			title={
				draft ? (
					<fbt desc="Preview dialog title for adding a breast or bottle feeding">
						Add Feeding Entry
					</fbt>
				) : (
					<fbt desc="Title of the dialog to manually add a previous feeding session">
						Add Feeding Entry
					</fbt>
				)
			}
		/>
	);
}
