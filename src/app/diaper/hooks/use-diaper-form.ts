import type {
	DiaperChange,
	DiaperFormData,
	DiaperFormValues,
} from '@/types/diaper';
import { nanoid } from 'nanoid';
import { useMemo, useState } from 'react';
import { useAutomaticLocation } from '@/hooks/use-automatic-location';
import { useEntityForm } from '@/hooks/use-entity-form';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { diaperFormToDataSchema } from '@/types/diaper';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { dateToTimeInputValue } from '@/utils/date-to-time-input-value';
import {
	celsiusToFahrenheit,
	fahrenheitToCelsius,
} from '@/utils/unit-conversions';
import { isAbnormalTemperature } from '../utils/is-abnormal-temperature';

function getDefaultValues(
	change: DiaperChange | undefined,
	presetDiaperProductId: string | undefined,
	presetType: 'stool' | 'urine' | undefined,
): DiaperFormValues {
	return {
		containsStool: change?.containsStool ?? presetType === 'stool',
		containsUrine:
			change?.containsUrine ??
			(presetType === undefined ||
				presetType === 'urine' ||
				presetType === 'stool'),
		date: dateToDateInputValue(change?.timestamp ?? new Date()),
		diaperProductId: change?.diaperProductId ?? presetDiaperProductId ?? '',
		leakage: change?.leakage ?? false,
		locationLatitude: change?.locationLatitude?.toString() ?? '',
		locationLongitude: change?.locationLongitude?.toString() ?? '',
		notes: change?.notes ?? '',
		pottyStool: change?.pottyStool ?? false,
		pottyUrine: change?.pottyUrine ?? false,
		temperature: change?.temperature?.toString() ?? '',
		time: dateToTimeInputValue(change?.timestamp ?? new Date()),
	};
}

/** Values and saving of the diaper entry form, without its layout. */
export function useDiaperForm({
	change,
	onClose,
	onSave,
	presetDiaperProductId,
	presetType,
	retainDraft,
}: {
	change?: DiaperChange;
	onClose: () => void;
	/** Returning `false` keeps the form open with `saveFailed` set. */
	onSave: (change: DiaperChange) => void | boolean;
	presetDiaperProductId?: string;
	presetType?: 'stool' | 'urine';
	/** Keep what was entered when the defaults change. */
	retainDraft?: boolean;
}) {
	const [unitSystem] = useUnitSystem();
	const isImperial = unitSystem === 'imperial';
	const [saveFailed, setSaveFailed] = useState(false);
	const { resolveLocation } = useAutomaticLocation({ enabled: !change });

	const defaultValues = useMemo(() => {
		const values = getDefaultValues(change, presetDiaperProductId, presetType);
		if (isImperial && values.temperature) {
			const celsius = Number.parseFloat(values.temperature);
			if (!Number.isNaN(celsius)) {
				values.temperature = celsiusToFahrenheit(celsius).toFixed(1);
			}
		}
		return values;
	}, [change, presetDiaperProductId, presetType, isImperial]);

	const form = useEntityForm<DiaperFormValues, undefined, DiaperFormData>(
		diaperFormToDataSchema,
		defaultValues,
		{ retainDraft },
	);

	const temperature = form.watch('temperature');

	const isTemperatureAbnormal = Boolean(
		temperature &&
		isAbnormalTemperature(
			isImperial
				? fahrenheitToCelsius(Number.parseFloat(temperature))
				: Number.parseFloat(temperature),
		),
	);

	const handleSave = async (parsedValues: DiaperFormData) => {
		let temperature = parsedValues.temperature;
		if (isImperial && temperature != null) {
			temperature = Math.round(fahrenheitToCelsius(temperature) * 10) / 10;
		}

		const { latitude, longitude } = await resolveLocation(
			parsedValues.locationLatitude ?? change?.locationLatitude,
			parsedValues.locationLongitude ?? change?.locationLongitude,
			parsedValues.timestamp,
		);

		const updatedChange: DiaperChange = {
			...change,
			containsStool: parsedValues.containsStool,
			containsUrine: parsedValues.containsUrine,
			diaperProductId: parsedValues.diaperProductId,
			id: change?.id || nanoid(),
			leakage: parsedValues.leakage,
			locationLatitude: latitude,
			locationLongitude: longitude,
			notes: parsedValues.notes,
			pottyStool: parsedValues.pottyStool,
			pottyUrine: parsedValues.pottyUrine,
			temperature,
			timestamp: parsedValues.timestamp,
		};

		if (onSave(updatedChange) === false) {
			setSaveFailed(true);
			return;
		}
		onClose();
	};

	return {
		form,
		handleSave,
		isImperial,
		isTemperatureAbnormal,
		saveFailed,
		setSaveFailed,
	};
}
