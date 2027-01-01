import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
	useLatestDiaperChangeRecord,
	useUpsertDiaperChangeForProfile,
} from '@/hooks/use-diaper-changes';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useProfile, useProfilesSnapshot } from '@/hooks/use-profile';
import { careChildName } from './components/care-draft-child';
import {
	CareHistoryHeader,
	CareUnavailable,
} from './components/care-route-sections';
import DiaperForm from './components/diaper-form';
import DiaperHistoryList from './components/diaper-history-list';

interface Draft {
	id: string;
	type?: 'urine' | 'stool';
}

export default function CareDiaperPage() {
	const [browsedChild] = useProfile();
	const profiles = useProfilesSnapshot();
	const [draft, setDraft] = useState<Draft>();
	const latestChange = useLatestDiaperChangeRecord(draft?.id ?? null);
	const upsert = useUpsertDiaperChangeForProfile();
	const { from, setRange, to } = useHistoryRangeParams('/diaper');
	const enabled = browsedChild?.trackDiapers === true;

	return (
		<div className="w-full space-y-6">
			{enabled ? (
				<section className="space-y-2 border-y py-3">
					<h2 className="text-base font-medium">
						<fbt desc="Heading above quick diaper entries naming their initial child">
							Log a diaper for{' '}
							<fbt:param name="child">{careChildName(browsedChild)}</fbt:param>
						</fbt>
					</h2>
					<div className="flex flex-wrap gap-2">
						<Button
							className="min-h-11 flex-1"
							data-testid="quick-urine-button"
							onClick={() => setDraft({ id: browsedChild.id, type: 'urine' })}
							variant="outline"
						>
							<fbt desc="Label for a button that tracks a urine diaper">
								Urine
							</fbt>
						</Button>
						<Button
							className="min-h-11 flex-1"
							data-testid="quick-stool-button"
							onClick={() => setDraft({ id: browsedChild.id, type: 'stool' })}
							variant="outline"
						>
							<fbt desc="Label for a button that tracks a stool diaper">
								Stool
							</fbt>
						</Button>
					</div>
				</section>
			) : (
				<CareUnavailable
					description={
						browsedChild ? (
							<fbt desc="Notice on the diaper page when the browsed child does not track diapers">
								Diaper tracking is off for{' '}
								<fbt:param name="child">
									{careChildName(browsedChild)}
								</fbt:param>.
							</fbt>
						) : (
							<fbt desc="Notice when there is no child profile to track diapers for">
								No child selected for diaper tracking.
							</fbt>
						)
					}
					feature="trackDiapers"
					onAdd={(id) => setDraft({ id })}
					profiles={profiles}
				/>
			)}
			<section>
				{enabled && (
					<CareHistoryHeader
						child={browsedChild}
						from={from}
						onAdd={() => setDraft({ id: browsedChild.id })}
						setRange={setRange}
						to={to}
					/>
				)}
				<DiaperHistoryList flat visible={enabled} />
			</section>
			{draft && (
				<DiaperForm
					draft={{
						feature: 'trackDiapers',
						id: draft.id,
						onChange: (id) => setDraft({ ...draft, id }),
					}}
					onClose={() => setDraft(undefined)}
					onSave={(change) => upsert(change, draft.id)}
					presetDiaperProductId={latestChange?.diaperProductId}
					presetType={draft.type}
					title={
						<fbt desc="Title of the dialog to manually add a previous diaper change">
							Add Diaper Entry
						</fbt>
					}
				/>
			)}
		</div>
	);
}
