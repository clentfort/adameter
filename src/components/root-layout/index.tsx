'use client';

import '@/i18n';
import { usePathname } from 'next/navigation';
import { lazy, Suspense, useRef } from 'react';
import { useCareLayout } from '@/hooks/use-care-layout';
import { BackupReminder } from '../backup-reminder';
import ConsoleDebugger from '../console-debugger';
import ProfilePrompt from '../profile-prompt';
import { Toaster } from '../ui/toaster';
import { Wrapped } from '../wrapped/wrapped';
import { CollapsingHeader } from './collapsing-header';
import { Footer } from './footer';
import { RoomInviteHandler } from './room-invite-handler';
import { useHeaderScrollProgress } from './use-header-scroll-progress';

// Preview chunks are loaded only when enabled. The installed app may be offline
// before it has cached them; keep the classic header usable in that case.
const CareHeader = lazy(() =>
	import('./care-header').catch(() => ({ default: CollapsingHeader })),
);

const CareTheme = lazy(() =>
	import('../care/care-theme').catch(() => ({ default: () => <></> })),
);

interface RootLayoutProps {
	children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
	const pathname = usePathname();
	const [careLayout] = useCareLayout();
	const containerRef = useRef<HTMLDivElement>(null);

	const isSettingsPage = pathname.startsWith('/settings');

	useHeaderScrollProgress(containerRef);

	return (
		<div
			className="flex flex-col min-h-screen items-center"
			ref={containerRef}
			style={{ '--header-scroll-progress': '0' } as React.CSSProperties}
		>
			<main className="flex flex-col items-center max-w-md mx-auto w-full flex-grow">
				{!isSettingsPage &&
					(careLayout ? (
						<Suspense fallback={<div className="h-45" />}>
							<CareHeader />
						</Suspense>
					) : (
						<CollapsingHeader />
					))}
				<div
					className="px-4 pb-4 w-full"
					style={{ paddingTop: 'var(--header-content-gap)' }}
				>
					<Suspense fallback={null}>
						<RoomInviteHandler />
						<ProfilePrompt />
					</Suspense>
					{!isSettingsPage && pathname !== '/' && <Wrapped />}
					{children}
				</div>
			</main>
			{careLayout && (
				<Suspense fallback={null}>
					<CareTheme />
				</Suspense>
			)}
			<ConsoleDebugger />
			<BackupReminder />
			<Toaster />
			<Footer />
		</div>
	);
}
