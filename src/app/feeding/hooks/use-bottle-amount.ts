import { useMemo } from 'react';
import { useLanguage } from '@/contexts/i18n-context';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { flOzToMl, mlToFlOz } from '@/utils/unit-conversions';

/**
 * Bottle amounts are stored in ml and shown in the user's unit system.
 */
export function useBottleAmount() {
	const [unitSystem] = useUnitSystem();
	const { locale } = useLanguage();
	const isImperial = unitSystem === 'imperial';

	return useMemo(() => {
		const numberFormat = new Intl.NumberFormat(locale.replace('_', '-'), {
			maximumFractionDigits: 1,
		});

		return {
			format: (ml: number) =>
				isImperial
					? `${numberFormat.format(mlToFlOz(ml))} fl oz`
					: `${numberFormat.format(ml)} ml`,
			// Turns a value typed in the user's unit into ml.
			fromInput: (value: string): number | undefined => {
				const amount = Number(value);
				if (value.trim() === '' || !(amount > 0)) return undefined;
				return Math.round(isImperial ? flOzToMl(amount) : amount);
			},
			isImperial,
			toInput: (ml: number | undefined) => {
				if (ml === undefined) return '';
				return isImperial
					? (Math.round(mlToFlOz(ml) * 10) / 10).toString()
					: ml.toString();
			},
		};
	}, [isImperial, locale]);
}
