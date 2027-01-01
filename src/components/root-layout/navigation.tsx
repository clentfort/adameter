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
import { pages } from './navigation-pages';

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
