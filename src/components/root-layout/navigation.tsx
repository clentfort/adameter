import type { ReactNode } from 'react';
import type { ProfileFeature } from '@/hooks/use-profile-features';
import { fbt } from 'fbtee';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
	NavigationMenu,
	NavigationMenuItem,
	NavigationMenuLink,
	NavigationMenuList,
	navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu';
import { useProfileFeatures } from '@/hooks/use-profile-features';
import '@/i18n';

interface Page {
	feature?: ProfileFeature;
	icon: string;
	label: () => ReactNode;
	path: string;
}

const pages: Page[] = [
	{
		feature: 'feeding',
		icon: '🍼',
		label: () => fbt('Feeding', 'Title of the Feeding tab'),
		path: '/feeding',
	},
	{
		feature: 'diapers',
		icon: '👶',
		label: () => fbt('Diaper', 'Title of the Diaper tab'),
		path: '/diaper',
	},
	{
		icon: '📏',
		label: () => fbt('Growth', 'Title of the Growth tab'),
		path: '/growth',
	},
	{
		icon: '📅',
		label: () => fbt('Events', 'Title of the Events tab'),
		path: '/events',
	},
	{
		icon: '📊',
		label: () => fbt('Statistics', 'Title of the Statistics tab'),
		path: '/statistics',
	},
];

export default function Navigation() {
	const pathname = usePathname();
	const features = useProfileFeatures();

	const visiblePages = pages.filter(
		(page) => !page.feature || features[page.feature],
	);

	return (
		<div
			className="!transition-none"
			style={{
				marginLeft: `calc(48px * var(--header-scroll-progress))`,
			}}
		>
			<NavigationMenu className="w-full max-w-none">
				<NavigationMenuList className="w-full grid grid-flow-col auto-cols-fr">
					{visiblePages.map((page) => {
						const isActive = pathname === page.path;
						return (
							<NavigationMenuItem key={page.path}>
								<NavigationMenuLink
									active={isActive}
									className={`${navigationMenuTriggerStyle()} flex w-full flex-col items-center py-2 text-xs sm:flex-row sm:gap-1 sm:px-2 sm:text-sm`}
									render={<Link href={page.path} />}
								>
									<span className="h-4 w-4">{page.icon}</span>
									<span className="hidden xs:inline">{page.label()}</span>
								</NavigationMenuLink>
							</NavigationMenuItem>
						);
					})}
				</NavigationMenuList>
			</NavigationMenu>
		</div>
	);
}
