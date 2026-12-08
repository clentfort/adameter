'use client';

import { nanoid } from 'nanoid';
import { useSearchParams } from 'next/navigation';
import { useContext, useEffect, useState } from 'react';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { DataSynchronizationContext } from '@/contexts/data-synchronization-context';
import {
	useProfile,
	useProfileIds,
	useUpsertProfile,
} from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import ProfileForm from './profile-form';

export default function ProfilePrompt() {
	const searchParams = useSearchParams();
	const { room } = useContext(DataSynchronizationContext);
	const [profile] = useProfile();
	const profileIds = useProfileIds();
	const upsertProfile = useUpsertProfile();
	const [, setSelectedProfileId] = useSelectedProfileId();
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	if (!mounted) {
		return null;
	}

	const invitedRoom = searchParams.get('room');
	if (
		(invitedRoom && invitedRoom !== room) ||
		profileIds.length > 0 ||
		profile?.optedOut
	) {
		return null;
	}

	return (
		<Dialog open={true}>
			<DialogContent className="sm:max-w-[425px]" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>
						<fbt desc="Title for the profile setup dialog">
							Welcome to AdaMeter!
						</fbt>
					</DialogTitle>
					<DialogDescription>
						<fbt desc="Description for the profile setup dialog">
							To show growth percentiles on your charts, we need to know your
							child&apos;s date of birth and biological sex.
						</fbt>
					</DialogDescription>
				</DialogHeader>
				<ProfileForm
					onOptOut={() => {
						const id = nanoid();
						upsertProfile({
							id,
							optedOut: true,
							trackDiapers: true,
							trackFeeding: true,
						});
						setSelectedProfileId(id);
					}}
					onSave={(data) => {
						const id = nanoid();
						upsertProfile({
							...data,
							id,
							optedOut: false,
							trackDiapers: true,
							trackFeeding: true,
						});
						setSelectedProfileId(id);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
