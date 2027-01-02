import type {
	BottleContents,
	FeedingFormValues,
	FeedingSession,
	FeedingSessionFormData,
} from '@/types/feeding';
import { nanoid } from 'nanoid';
import { useMemo, useState } from 'react';
import { useAutomaticLocation } from '@/hooks/use-automatic-location';
import { useEntityForm } from '@/hooks/use-entity-form';
import { useLastBottleContents } from '@/hooks/use-feeding-sessions';
import { feedingSessionFormToDataSchema } from '@/types/feeding';
import { sessionDefaults } from '../components/session-fields';
import { useBottleAmount } from './use-bottle-amount';

function getDefaultValues(
	feeding: FeedingSession | undefined,
	defaultType: FeedingSession['type'],
	defaultContents: BottleContents,
	amountToInput: (ml: number | undefined) => string,
): FeedingFormValues {
	const bottle = feeding && feeding.type === 'bottle' ? feeding : undefined;

	return {
		amount: bottle ? amountToInput(bottle.amount) : '',
		breast: feeding && feeding.type === 'breast' ? feeding.breast : 'left',
		contents: bottle ? bottle.contents : defaultContents,
		...sessionDefaults(feeding),
		locationLatitude: feeding?.locationLatitude?.toString() ?? '',
		locationLongitude: feeding?.locationLongitude?.toString() ?? '',
		type: feeding ? feeding.type : defaultType,
	};
}

/** Values and saving of the feeding entry form, without its layout. */
export function useFeedingForm({
	defaultType = 'breast',
	feeding,
	onClose,
	onSave,
	profileId,
	retainDraft,
}: {
	defaultType?: FeedingSession['type']; // For new entries.
	feeding?: FeedingSession;
	onClose: () => void;
	/** Returning `false` keeps the form open with `saveFailed` set. */
	onSave: (session: FeedingSession) => void | boolean;
	/** Whose last bottle to start from; the selected child by default. */
	profileId?: string;
	/** Keep what was entered when the defaults change. */
	retainDraft?: boolean;
}) {
	const [saveFailed, setSaveFailed] = useState(false);
	const lastBottleContents = useLastBottleContents(profileId);
	const bottleAmount = useBottleAmount();
	const defaultValues = useMemo(
		() =>
			getDefaultValues(
				feeding,
				defaultType,
				lastBottleContents,
				bottleAmount.toInput,
			),
		[bottleAmount, defaultType, feeding, lastBottleContents],
	);
	const { resolveLocation } = useAutomaticLocation({ enabled: !feeding });

	const form = useEntityForm<
		FeedingFormValues,
		undefined,
		FeedingSessionFormData
	>(feedingSessionFormToDataSchema, defaultValues, { retainDraft });

	const handleSave = async (parsedValues: FeedingSessionFormData) => {
		const { latitude, longitude } = await resolveLocation(
			parsedValues.locationLatitude ?? feeding?.locationLatitude,
			parsedValues.locationLongitude ?? feeding?.locationLongitude,
			parsedValues.startTime,
		);

		const timing = {
			endTime: parsedValues.endTime,
			locationLatitude: latitude,
			locationLongitude: longitude,
			notes: parsedValues.notes,
			startTime: parsedValues.startTime,
		};

		// The type of a saved entry can't be changed here.
		const updated: FeedingSession =
			parsedValues.type === 'bottle'
				? {
						...(feeding && feeding.type === 'bottle' ? feeding : undefined),
						...timing,
						amount: bottleAmount.fromInput(parsedValues.amount),
						contents: parsedValues.contents,
						id: feeding ? feeding.id : nanoid(),
						type: 'bottle',
					}
				: {
						...feeding,
						...timing,
						breast: parsedValues.breast,
						id: feeding?.id ?? nanoid(),
						type: 'breast',
					};
		if (onSave(updated) === false) {
			setSaveFailed(true);
			return;
		}
		onClose();
	};

	return { form, handleSave, saveFailed, setSaveFailed };
}
