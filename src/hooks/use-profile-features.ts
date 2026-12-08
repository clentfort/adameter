import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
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
export function useRequireProfileFeature(feature: ProfileFeature) {
	const features = useProfileFeatures();
	const router = useRouter();
	const isEnabled = features[feature];
	const startPath = getStartPath(features);

	useEffect(() => {
		if (!isEnabled) {
			router.replace(startPath);
		}
	}, [isEnabled, router, startPath]);
}
