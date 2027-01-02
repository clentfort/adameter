import type { DiaperChange } from '@/types/diaper';
import { cn } from 'cn';
import { useState } from 'react';
import ReactConfetti from 'react-confetti';
import { careChildName } from '@/components/care/care-dialog';
import {
	CareHistoryHeader,
	CareUnavailable,
} from '@/components/care/care-sections';
import styles from '@/components/care/care.module.css';
import {
	useDiaperChangesTotal,
	useLatestDiaperChangeRecord,
	useUpsertDiaperChangeForProfile,
} from '@/hooks/use-diaper-changes';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useProfile, useProfilesSnapshot } from '@/hooks/use-profile';
import CareDiaperForm from './components/care-diaper-form';
import CareDiaperHistory from './components/care-diaper-history';

interface Draft {
	id: string;
	type?: 'stool' | 'urine';
}

export default function CareDiaperPage() {
	const [child] = useProfile();
	const profiles = useProfilesSnapshot();
	const [draft, setDraft] = useState<Draft>();
	const [celebrating, setCelebrating] = useState(false);
	const total = useDiaperChangesTotal();
	const latestChange = useLatestDiaperChangeRecord(draft?.id ?? null);
	const upsert = useUpsertDiaperChangeForProfile();
	const { from, setRange, to } = useHistoryRangeParams('/diaper');
	const enabled = child?.trackDiapers === true;

	const save = (change: DiaperChange) => {
		if (!draft || !upsert(change, draft.id)) return false;
		if (
			(draft.id === child?.id && total > 0 && total % 100 === 0) ||
			change.notes?.includes('🎉')
		) {
			setCelebrating(true);
		}
		return true;
	};

	return (
		<div className="w-full space-y-7">
			{celebrating && (
				<ReactConfetti
					onConfettiComplete={() => setCelebrating(false)}
					recycle={false}
				/>
			)}
			{enabled ? (
				<div className="grid grid-cols-2 gap-3">
					<button
						className={cn(styles.action, styles.urine)}
						data-testid="quick-urine-button"
						onClick={() => setDraft({ id: child.id, type: 'urine' })}
						type="button"
					>
						<span aria-hidden="true" className="text-2xl leading-none">
							💧
						</span>
						<fbt desc="Label for a button that tracks a urine diaper">
							Urine
						</fbt>
					</button>
					<button
						className={cn(styles.action, styles.stool)}
						data-testid="quick-stool-button"
						onClick={() => setDraft({ id: child.id, type: 'stool' })}
						type="button"
					>
						<span aria-hidden="true" className="text-2xl leading-none">
							💩
						</span>
						<fbt desc="Label for a button that tracks a stool diaper">
							Stool
						</fbt>
					</button>
				</div>
			) : (
				<CareUnavailable
					description={
						child ? (
							<fbt desc="Notice on the diaper page when the browsed child does not track diapers">
								Diaper tracking is off for{' '}
								<fbt:param name="child">{careChildName(child)}</fbt:param>.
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
			{enabled && (
				<section className="space-y-1">
					<CareHistoryHeader
						from={from}
						onAdd={() => setDraft({ id: child.id })}
						setRange={setRange}
						title={
							<fbt desc="Descedingly ordered history of events (i.e. diaper changes or feeding sessions)">
								History
							</fbt>
						}
						to={to}
					/>
					<CareDiaperHistory />
				</section>
			)}
			{draft && (
				<CareDiaperForm
					draft={{
						feature: 'trackDiapers',
						id: draft.id,
						onChange: (id) => setDraft({ ...draft, id }),
					}}
					onClose={() => setDraft(undefined)}
					onSave={save}
					presetDiaperProductId={latestChange?.diaperProductId}
					presetType={draft.type}
				/>
			)}
		</div>
	);
}
