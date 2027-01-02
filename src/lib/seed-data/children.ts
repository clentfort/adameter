import type { Sex } from '@/types/profile';

export interface SeedChild {
	/** Age today. The date of birth moves with the current date. */
	ageInDays: number;
	color: string;
	id: string;
	name: string;
	sex: Sex;
	trackDiapers: boolean;
	trackFeeding: boolean;
}

/** Out of diapers and no longer fed, with all that history still around. */
export const OLDER_CHILD: SeedChild = {
	ageInDays: 1310,
	color: 'bg-teal-500',
	id: 'seed-child-older',
	name: 'Mathilda',
	sex: 'girl',
	trackDiapers: false,
	trackFeeding: false,
};

/** In diapers and learning the potty. Feeding history ends at one year. */
export const TODDLER: SeedChild = {
	ageInDays: 590,
	color: 'bg-yellow-500',
	id: 'seed-child-toddler',
	name: 'Emil',
	sex: 'boy',
	trackDiapers: true,
	trackFeeding: false,
};

/** In diapers and being fed. */
export const BABY: SeedChild = {
	ageInDays: 74,
	color: 'bg-purple-500',
	id: 'seed-child-baby',
	name: 'Lotta',
	sex: 'girl',
	trackDiapers: true,
	trackFeeding: true,
};

export const SEED_CHILDREN = [OLDER_CHILD, TODDLER, BABY];
