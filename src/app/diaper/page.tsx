'use client';

import type { DiaperChange } from '@/types/diaper';
import { lazy, Suspense, useState } from 'react';
import ReactConfetti from 'react-confetti';
import HistoryHeader from '@/components/history-header';
import { useCareLayout } from '@/hooks/use-care-layout';
import {
	useDiaperChangesTotal,
	useUpsertDiaperChange,
} from '@/hooks/use-diaper-changes';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useRequireProfileFeature } from '@/hooks/use-profile-features';
import DiaperForm from './components/diaper-form';
import DiaperHistoryList from './components/diaper-history-list';
import DiaperTracker from './components/diaper-tracker';
import { useLastUsedDiaperProduct } from './hooks/use-last-used-diaper-product';

const CarePage = lazy(() =>
	import('./care-diaper-page').catch(() => ({
		default: LegacyOfflineFallback,
	})),
);

export default function DiaperPage() {
	const [preview] = useCareLayout();
	if (!preview) return <LegacyPage />;
	return (
		<Suspense fallback={null}>
			<CarePage />
		</Suspense>
	);
}

function LegacyOfflineFallback() {
	return <LegacyPage allowRedirectInPreview />;
}

function LegacyPage({
	allowRedirectInPreview = false,
}: {
	allowRedirectInPreview?: boolean;
}) {
	useRequireProfileFeature('diapers', allowRedirectInPreview);
	const [isAddEntryDialogOpen, setIsAddEntryDialogOpen] = useState(false);
	const [showConfetti, setShowConfetti] = useState(false);

	const totalChanges = useDiaperChangesTotal();
	const upsertDiaperChange = useUpsertDiaperChange();
	const lastUsedDiaperProduct = useLastUsedDiaperProduct();
	const { from, setRange, to } = useHistoryRangeParams('/diaper');

	const checkAndTriggerConfetti = (
		change: DiaperChange,
		totalChanges: number,
	) => {
		if (
			totalChanges % 100 === 0 ||
			(change.notes && change.notes.includes('🎉'))
		) {
			setShowConfetti(true);
		}
	};

	const handleSaveChange = (change: DiaperChange) => {
		upsertDiaperChange(change);
		checkAndTriggerConfetti(change, totalChanges);
	};

	const handleConfettiComplete = (
		confettiInstance?: { reset: () => void } | null,
	) => {
		setShowConfetti(false);
		if (confettiInstance && typeof confettiInstance.reset === 'function') {
			confettiInstance.reset();
		}
	};

	return (
		<>
			{showConfetti && (
				<ReactConfetti
					onConfettiComplete={handleConfettiComplete}
					recycle={false}
				/>
			)}
			<div className="w-full">
				<div className="w-full">
					<DiaperTracker onSave={handleSaveChange} />

					<div className="w-full mt-8">
						<HistoryHeader
							from={from}
							onAddEntry={() => setIsAddEntryDialogOpen(true)}
							onRangeChange={setRange}
							title={
								<fbt desc="Descedingly ordered history of events (i.e. diaper changes or feeding sessions)">
									History
								</fbt>
							}
							to={to}
						/>
						<DiaperHistoryList />
					</div>
				</div>
			</div>

			{isAddEntryDialogOpen && (
				<DiaperForm
					onClose={() => setIsAddEntryDialogOpen(false)}
					onSave={(change) => {
						handleSaveChange(change);
						setIsAddEntryDialogOpen(false);
					}}
					presetDiaperProductId={lastUsedDiaperProduct}
					title={
						<fbt desc="Title of the dialog to manually add a previous diaper change">
							Add Diaper Entry
						</fbt>
					}
				/>
			)}
		</>
	);
}
