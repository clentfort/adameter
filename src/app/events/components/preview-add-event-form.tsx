import type { ReactNode } from 'react';
import { cn } from 'cn';
import { fbt } from 'fbtee';
import { UsersRound, XIcon } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { careChildName } from '@/components/care/care-dialog';
import styles from '@/components/care/care.module.css';
import { childColor } from '@/components/care/child-color';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogTitle,
} from '@/components/ui/dialog';
import { useAddEventForProfiles } from '@/hooks/use-events';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { EventFormFields, useEventForm } from './event-form';

export default function PreviewAddEventForm({
	onClose,
	title,
}: {
	onClose: () => void;
	title: ReactNode;
}) {
	const groupName = useId();
	const profiles = useProfilesSnapshot();
	const [activeChildId] = useSelectedProfileId();
	const [selectedIds, setSelectedIds] = useState(() =>
		activeChildId ? [activeChildId] : [],
	);
	const [multi, setMulti] = useState(false);
	const [saveFailed, setSaveFailed] = useState(false);
	const addEventForProfiles = useAddEventForProfiles();
	const { form, resolveEventData } = useEventForm();
	const {
		formState: { isSubmitting },
		handleSubmit,
	} = form;
	const saving = useRef(false);
	const mounted = useRef(false);

	useLayoutEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const missingIds = selectedIds.filter(
		(id) => !profiles.some((profile) => profile.id === id),
	);
	const selectedChild =
		selectedIds.length === 1
			? profiles.find((profile) => profile.id === selectedIds[0])
			: undefined;
	const canSave = selectedIds.length > 0 && missingIds.length === 0;

	const changeSelection = (id: string, checked: boolean) => {
		setSaveFailed(false);
		setSelectedIds((ids) =>
			!multi
				? [id]
				: checked
					? [...ids, id]
					: ids.filter((selectedId) => selectedId !== id),
		);
	};

	const toggleMode = () => {
		setSaveFailed(false);
		if (multi) {
			const firstAvailable =
				selectedIds.find((id) => !missingIds.includes(id)) ??
				profiles.find((profile) => profile.id === activeChildId)?.id;
			setSelectedIds(firstAvailable ? [firstAvailable] : []);
		}
		setMulti(!multi);
	};

	return (
		<Dialog
			onOpenChange={(open, details) => {
				if (open) return;
				if (saving.current) details.cancel();
				else onClose();
			}}
			open
		>
			<DialogContent
				className={styles.dialog}
				initialFocus={false}
				showCloseButton={false}
			>
				<form
					className={styles.form}
					onSubmit={(event) => {
						event.preventDefault();
						if (saving.current || !canSave) return;
						saving.current = true;
						setSaveFailed(false);
						// The selection belongs to this submit, not the child currently being browsed.
						const targets = selectedIds;
						void handleSubmit(async (values) => {
							const data = await resolveEventData(values);
							if (!mounted.current) return;
							if (addEventForProfiles(data, targets)) onClose();
							else setSaveFailed(true);
						})(event)
							.catch((error: unknown) => {
								// eslint-disable-next-line no-console
								console.error('Failed to add event', error);
								if (mounted.current) setSaveFailed(true);
							})
							.finally(() => {
								saving.current = false;
							});
					}}
				>
					<div className="flex min-h-11 shrink-0 items-center pt-4 pr-14 pb-3 pl-5">
						<DialogTitle className="text-lg leading-tight font-semibold">
							{title}
						</DialogTitle>
						<DialogClose
							disabled={isSubmitting}
							render={
								<Button
									className="absolute top-4 right-4"
									size="icon-sm"
									variant="ghost"
								/>
							}
						>
							<XIcon />
							<span className="sr-only">
								<fbt common>Close</fbt>
							</span>
						</DialogClose>
					</div>
					<div className={styles.fields} data-testid="care-dialog-fields">
						<fieldset className="min-w-0 space-y-2" disabled={isSubmitting}>
							<legend className="font-medium">
								{multi ? (
									<fbt desc="Label for the children receiving copies of the event">
										Children
									</fbt>
								) : (
									<fbt desc="Label for the child who gets the care entry being edited">
										Child
									</fbt>
								)}
							</legend>
							<div className="flex flex-wrap gap-2">
								{profiles.map((profile) => (
									<label
										className={cn(styles.choice, styles.child)}
										key={profile.id}
										style={childColor(profile.color)}
									>
										<input
											checked={selectedIds.includes(profile.id)}
											name={groupName}
											onChange={(event) =>
												changeSelection(profile.id, event.target.checked)
											}
											type={multi ? 'checkbox' : 'radio'}
										/>
										{!selectedIds.includes(profile.id) && (
											<span
												aria-hidden="true"
												className={cn(
													styles.childDot,
													'size-2.5 shrink-0 rounded-full',
												)}
											/>
										)}
										<span className="wrap-anywhere">
											{careChildName(profile)}
										</span>
									</label>
								))}
								{multi &&
									missingIds.map((id) => (
										<label
											className={cn(styles.choice, styles.child)}
											key={id}
											style={childColor()}
										>
											<input
												checked
												name={groupName}
												onChange={() => changeSelection(id, false)}
												type="checkbox"
											/>
											{fbt('Unavailable', 'A child profile no longer exists')}
										</label>
									))}
							</div>
							{(profiles.length > 1 || multi) && (
								<Button
									aria-pressed={multi}
									className="h-auto whitespace-normal"
									onClick={toggleMode}
									type="button"
									variant={multi ? 'secondary' : 'outline'}
								>
									<UsersRound aria-hidden="true" />
									<fbt desc="Toggle multiple-child selection when adding an event">
										Select multiple children
									</fbt>
								</Button>
							)}
						</fieldset>
						<fieldset className="min-w-0" disabled={isSubmitting}>
							<EventFormFields form={form} />
						</fieldset>
					</div>
					<div className={cn(styles.footer, 'shrink-0')}>
						{(saveFailed || missingIds.length > 0 || !profiles.length) && (
							<div className="mb-2 text-sm text-destructive" role="alert">
								{!profiles.length ? (
									<fbt desc="Shown when there are no child profiles to add an event for">
										No children are available.
									</fbt>
								) : missingIds.length > 0 ? (
									<fbt desc="Shown when a child selected for a new event was removed">
										A selected child is no longer available. Update your
										selection.
									</fbt>
								) : (
									fbt(
										"Couldn't save the event. Try again.",
										'Error shown when a new event could not be saved',
									)
								)}
							</div>
						)}
						<Button
							className={cn(
								'h-auto min-h-12 w-full rounded-xl py-2 text-base font-semibold whitespace-normal',
								selectedChild && styles.child,
							)}
							data-testid="save-button"
							disabled={isSubmitting || !canSave}
							style={selectedChild && childColor(selectedChild.color)}
							type="submit"
						>
							{selectedChild ? (
								<fbt desc="Save button that names the child receiving the care entry">
									Save for{' '}
									<fbt:param name="child">
										{careChildName(selectedChild)}
									</fbt:param>
								</fbt>
							) : canSave ? (
								<fbt desc="Save button for a new event copied to more than one child">
									Save for{' '}
									<fbt:param name="count">{selectedIds.length}</fbt:param>{' '}
									children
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
