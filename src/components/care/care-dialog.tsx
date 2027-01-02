import type { ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import type { Profile } from '@/types/profile';
import { cn } from 'cn';
import { fbt } from 'fbtee';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import styles from './care.module.css';
import { childColor } from './child-color';

export type CareFeature = 'trackDiapers' | 'trackFeeding';

/** Who an entry is saved for. Independent of the child being browsed. */
export interface CareDraftChild {
	feature?: CareFeature;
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

function ChildChoice({
	disabled,
	draft,
	onChange,
	profiles,
}: {
	disabled: boolean;
	draft: CareDraftChild;
	onChange?: (id: string) => void;
	profiles: Profile[];
}) {
	const name = useId();
	const child = profiles.find((profile) => profile.id === draft.id);
	const { feature, originalId } = draft;
	const options = profiles.filter(
		(profile) => !feature || profile[feature] || profile.id === originalId,
	);
	const selectable =
		onChange && options.some((profile) => profile.id !== draft.id);

	if (!selectable) {
		return (
			<span className="min-w-0 wrap-anywhere text-lg font-semibold">
				{child
					? careChildName(child)
					: fbt('Unavailable', 'A child profile no longer exists')}
			</span>
		);
	}
	return (
		<fieldset className="min-w-0" disabled={disabled}>
			<legend className="sr-only">
				<fbt desc="Label for the child who gets the care entry being edited">
					Child
				</fbt>
			</legend>
			<div className="flex flex-wrap gap-2">
				{options.map((profile) => (
					<label
						className={cn(styles.choice, styles.child)}
						key={profile.id}
						style={childColor(profile.color)}
					>
						<input
							checked={profile.id === draft.id}
							name={name}
							onChange={() => onChange(profile.id)}
							type="radio"
						/>
						{profile.id !== draft.id && (
							<span
								aria-hidden="true"
								className={cn(
									styles.childDot,
									'size-2.5 shrink-0 rounded-full',
								)}
							/>
						)}
						<span className="wrap-anywhere">{careChildName(profile)}</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}

/**
 * The one dialog of the preview. The child sits next to the title and Save
 * names it in its color; only the fields in between scroll.
 */
export function CareDialog<
	TFieldValues extends FieldValues,
	TTransformedValues extends FieldValues | undefined = undefined,
>({
	children,
	draft,
	error,
	form,
	onChildChange,
	onClose,
	onSave,
	saveDisabled,
	saveFailed,
	title,
}: {
	children: ReactNode;
	draft?: CareDraftChild;
	error?: ReactNode;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	form: UseFormReturn<TFieldValues, any, TTransformedValues>;
	onChildChange?: (id: string) => void;
	onClose: () => void;
	onSave: (
		data: TTransformedValues extends undefined
			? TFieldValues
			: TTransformedValues,
	) => Promise<void> | void;
	saveDisabled?: boolean;
	saveFailed?: boolean;
	title: ReactNode;
}) {
	const profiles = useProfilesSnapshot();
	const child = profiles.find((profile) => profile.id === draft?.id);
	const { formState, handleSubmit } = form;

	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open>
			<DialogContent className={styles.dialog} initialFocus={false}>
				<form
					className={styles.form}
					onSubmit={(event) => {
						void handleSubmit((data) =>
							// eslint-disable-next-line @typescript-eslint/no-explicit-any
							onSave(data as unknown as any),
						)(event);
					}}
				>
					<div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 pt-4 pr-14 pb-3 pl-5">
						<DialogTitle className="text-lg leading-tight font-semibold">
							{title}
						</DialogTitle>
						{draft && (
							<ChildChoice
								disabled={formState.isSubmitting}
								draft={draft}
								onChange={draft.onChange && onChildChange}
								profiles={profiles}
							/>
						)}
					</div>
					<div className={styles.fields} data-testid="care-dialog-fields">
						{children}
					</div>
					<div className={styles.footer}>
						{(error || saveFailed) && (
							<div className="mb-2 text-sm text-destructive" role="alert">
								{error || (
									<fbt desc="Error shown when a child or an existing care entry has changed or is no longer available for saving">
										This entry or child is no longer available for this change.
										Check the child and try again.
									</fbt>
								)}
							</div>
						)}
						<Button
							className={cn(
								'h-auto min-h-12 w-full rounded-xl py-2 text-base font-semibold whitespace-normal',
								child && styles.child,
							)}
							data-testid="save-button"
							disabled={formState.isSubmitting || saveDisabled}
							style={childColor(child?.color)}
							type="submit"
						>
							{child ? (
								<fbt desc="Save button that names the child receiving the care entry">
									Save for{' '}
									<fbt:param name="child">{careChildName(child)}</fbt:param>
								</fbt>
							) : (
								<fbt common>Save</fbt>
							)}
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
