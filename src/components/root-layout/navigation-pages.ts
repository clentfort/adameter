import type { ReactNode } from 'react';
import type { ProfileFeature } from '@/hooks/use-profile-features';
import { fbt } from 'fbtee';
import '@/i18n';

interface Page {
	feature?: ProfileFeature;
	icon: string;
	label: () => ReactNode;
	path: string;
}

export const pages: Page[] = [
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
