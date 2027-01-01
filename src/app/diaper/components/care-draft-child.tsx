import type { Profile } from '@/types/profile';
import { fbt } from 'fbtee';
import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { useProfilesSnapshot } from '@/hooks/use-profile';

// Keep the single dialog usable on short screens, including when a keyboard opens.
export const CARE_DIALOG_CONTENT =
	'max-h-[calc(100dvh-2rem)] overflow-y-auto [&_input]:min-h-11 [&_[role=tab]]:min-h-11 [&_[role=tablist]]:h-auto';

export type CareFeature = 'trackDiapers' | 'trackFeeding';

export interface CareDraftChild {
	feature: CareFeature;
	id: string;
	onChange?: (id: string) => void;
	originalId?: string;
}

export function careChildName(profile: Profile) {
	return (
		profile.name ||
		fbt('Unnamed child', 'Name shown when an older child profile has no name')
	);
}

/** A form recipient is independent of the child being browsed on the page. */
export function CareDraftChildField({
	disabled,
	draft,
	onChange,
}: {
	disabled: boolean;
	draft: CareDraftChild;
	onChange?: (id: string) => void;
}) {
	const id = useId();
	const profiles = useProfilesSnapshot();
	const child = profiles.find((profile) => profile.id === draft.id);
	const options = profiles.filter(
		(profile) => profile[draft.feature] || profile.id === draft.originalId,
	);
	const selectable =
		onChange &&
		(options.length > 1 ||
			(options.length === 1 && options[0].id !== draft.id));
	if (!selectable) {
		return (
			<p className="border-y py-2 text-sm">
				<fbt desc="Line naming the child a draft will be saved for">
					Child:{' '}
					<fbt:param name="child">
						{child
							? careChildName(child)
							: fbt('Unavailable', 'A child profile no longer exists')}
					</fbt:param>
				</fbt>
			</p>
		);
	}
	return (
		<div className="grid gap-1 border-y py-2">
			<Label htmlFor={id}>
				<fbt desc="Label for the child who gets the care entry being edited">
					Child
				</fbt>
			</Label>
			<select
				className="min-h-11 w-full rounded-md border bg-background px-2 text-base focus-visible:outline-2 focus-visible:outline-ring"
				disabled={disabled}
				id={id}
				onChange={(event) => onChange(event.target.value)}
				value={draft.id}
			>
				{!options.some((profile) => profile.id === draft.id) && (
					<option disabled value={draft.id}>
						{child
							? careChildName(child)
							: fbt('Unavailable', 'A child profile no longer exists')}
					</option>
				)}
				{options.map((profile) => (
					<option key={profile.id} value={profile.id}>
						{careChildName(profile)}
					</option>
				))}
			</select>
		</div>
	);
}

export function CareDraftRecipient({ draft }: { draft: CareDraftChild }) {
	const profiles = useProfilesSnapshot();
	const child = profiles.find((profile) => profile.id === draft.id);
	return child ? (
		<fbt desc="Save button that names the child receiving the care entry">
			Save for <fbt:param name="child">{careChildName(child)}</fbt:param>
		</fbt>
	) : (
		<fbt common>Save</fbt>
	);
}

export function CareDraftSaveError() {
	return (
		<p className="text-sm text-destructive" role="alert">
			<fbt desc="Error shown when a child or an existing care entry has changed or is no longer available for saving">
				This entry or child is no longer available for this change. Check the
				child and try again.
			</fbt>
		</p>
	);
}
