import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getItem, STORAGE_KEYS } from '@/lib/storage';
import { useProfile } from './use-profile';

export interface ProfileFeatures {
	diapers: boolean;
	feeding: boolean;
}

export type ProfileFeature = keyof ProfileFeatures;

const ALL_FEATURES: ProfileFeatures = { diapers: true, feeding: true };

/** Features tracked for the selected child. */
export function useProfileFeatures(): ProfileFeatures {
	const [profile] = useProfile();

	if (!profile) {
		return ALL_FEATURES;
	}

	return { diapers: profile.trackDiapers, feeding: profile.trackFeeding };
}

export function getStartPath({ diapers, feeding }: ProfileFeatures): string {
	if (feeding) {
		return '/feeding';
	}
	if (diapers) {
		return '/diaper';
	}
	return '/growth';
}

/** Leaves the page when the selected child does not track `feature`. */
export function useRequireProfileFeature(
	feature: ProfileFeature,
	allowRedirectInPreview = false,
) {
	const features = useProfileFeatures();
	const router = useRouter();
	const isEnabled = features[feature];
	const startPath = getStartPath(features);

	useEffect(() => {
		// The preview hook deliberately reports off during hydration. Read the
		// device preference here so the legacy effect cannot redirect first.
		if (
			!isEnabled &&
			(allowRedirectInPreview || getItem(STORAGE_KEYS.CARE_LAYOUT) !== 'true')
		) {
			router.replace(startPath);
		}
	}, [allowRedirectInPreview, isEnabled, router, startPath]);
}
