'use client';

import type { Profile, ProfileFormValues, Sex } from '@/types/profile';
import { fbs } from 'fbtee';
import { Check } from 'lucide-react';
import { useMemo } from 'react';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useEntityForm } from '@/hooks/use-entity-form';
import { profileFormSchema } from '@/types/profile';

interface ProfileFormProps {
	initialData?: Profile | null;
	onOptOut?: () => void;
	onSave: (data: ProfileFormValues) => void;
}

const COLORS = [
	'bg-slate-500',
	'bg-red-500',
	'bg-orange-500',
	'bg-amber-500',
	'bg-yellow-500',
	'bg-lime-500',
	'bg-green-500',
	'bg-emerald-500',
	'bg-teal-500',
	'bg-cyan-500',
	'bg-sky-500',
	'bg-blue-500',
	'bg-indigo-500',
	'bg-violet-500',
	'bg-purple-500',
	'bg-fuchsia-500',
	'bg-pink-500',
	'bg-rose-500',
];

function getDefaultValues(
	initialData: Profile | null | undefined,
	fallbackColor: string,
): ProfileFormValues {
	return {
		color: initialData?.color ?? fallbackColor,
		dob: initialData?.dob ?? '',
		name: initialData?.name ?? '',
		sex: initialData?.sex ?? 'boy',
		trackDiapers: initialData ? initialData.trackDiapers : true,
		trackFeeding: initialData ? initialData.trackFeeding : true,
	};
}

export default function ProfileForm({
	initialData,
	onOptOut,
	onSave,
}: ProfileFormProps) {
	const fallbackColor = useMemo(
		() => COLORS[Math.floor(Math.random() * COLORS.length)],
		[],
	);

	const defaultValues = useMemo(
		() => getDefaultValues(initialData, fallbackColor),
		[fallbackColor, initialData],
	);

	const {
		formState: { isValid },
		handleSubmit,
		register,
		setValue,
		watch,
	} = useEntityForm<ProfileFormValues, undefined, ProfileFormValues>(
		profileFormSchema,
		defaultValues,
	);

	const color = watch('color');
	const sex = watch('sex');
	const trackDiapers = watch('trackDiapers');
	const trackFeeding = watch('trackFeeding');

	return (
		<form
			className="space-y-6 py-4"
			onSubmit={handleSubmit((data) => onSave(data))}
		>
			<div className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="name">
						<fbt desc="Label for child name input">Name</fbt>
					</Label>
					<Input
						id="name"
						placeholder={fbs('Name', 'Placeholder for child name input')}
						type="text"
						{...register('name')}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="dob">
						<fbt desc="Label for date of birth input">Date of Birth</fbt>
					</Label>
					<Input id="dob" type="date" {...register('dob')} />
				</div>
				<div className="space-y-2">
					<Label htmlFor="sex">
						<fbt desc="Label for biological sex select">Sex</fbt>
					</Label>
					<Select
						onValueChange={(value) => {
							setValue('sex', value as Sex, { shouldValidate: true });
						}}
						value={sex}
					>
						<SelectTrigger id="sex">
							<SelectValue
								placeholder={
									<fbt desc="Placeholder for sex selection">Select sex</fbt>
								}
							/>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="boy">
								<fbt desc="Option for boy in sex selection">Boy</fbt>
							</SelectItem>
							<SelectItem value="girl">
								<fbt desc="Option for girl in sex selection">Girl</fbt>
							</SelectItem>
						</SelectContent>
					</Select>
				</div>
				<div className="space-y-2">
					<Label>
						<fbt desc="Label for color selection">Color</fbt>
					</Label>
					<div className="flex flex-wrap gap-2">
						{COLORS.map((colorOption) => (
							<button
								aria-label={colorOption}
								className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all ${colorOption} ${
									color === colorOption
										? 'border-slate-900 scale-110'
										: 'border-transparent hover:scale-105'
								}`}
								data-testid={`profile-color-${colorOption.replace('bg-', '')}`}
								key={colorOption}
								onClick={() => {
									setValue('color', colorOption, { shouldValidate: true });
								}}
								type="button"
							>
								{color === colorOption && (
									<Check className="h-4 w-4 text-white" />
								)}
							</button>
						))}
					</div>
				</div>
				<div className="space-y-3">
					<p className="text-sm text-muted-foreground">
						<fbt desc="Explains the per-child feature switches on the children settings page">
							Choose what you track for each child. Turning a feature off only
							hides it; existing entries are kept.
						</fbt>
					</p>
					<div className="flex items-center justify-between">
						<Label htmlFor="track-feeding">
							<fbt desc="Label for the switch that turns feeding tracking on or off for a child">
								Feeding
							</fbt>
						</Label>
						<Switch
							checked={trackFeeding}
							id="track-feeding"
							onCheckedChange={(checked) => {
								setValue('trackFeeding', checked, { shouldValidate: true });
							}}
						/>
					</div>
					<div className="flex items-center justify-between">
						<Label htmlFor="track-diapers">
							<fbt desc="Label for the switch that turns diaper tracking on or off for a child">
								Diapers
							</fbt>
						</Label>
						<Switch
							checked={trackDiapers}
							id="track-diapers"
							onCheckedChange={(checked) => {
								setValue('trackDiapers', checked, { shouldValidate: true });
							}}
						/>
					</div>
				</div>
			</div>

			<div className="flex flex-col gap-2 pt-4">
				<Button className="w-full" disabled={!isValid} type="submit">
					<fbt desc="Button to save profile information">Save Profile</fbt>
				</Button>
				<Button
					className="w-full text-muted-foreground text-xs"
					data-testid="profile-opt-out-button"
					onClick={onOptOut}
					type="button"
					variant="ghost"
				>
					<fbt desc="Button to opt out of providing profile information">
						I don&apos;t want to provide this information
					</fbt>
				</Button>
			</div>
		</form>
	);
}
