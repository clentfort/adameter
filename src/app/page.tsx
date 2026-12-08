'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { SplashScreen } from '@/components/splash-screen';
import { getStartPath, useProfileFeatures } from '@/hooks/use-profile-features';

export default function HomePage() {
	const startPath = getStartPath(useProfileFeatures());
	const router = useRouter();

	useEffect(() => {
		router.replace(startPath);
	}, [startPath, router]);

	return <SplashScreen />;
}
