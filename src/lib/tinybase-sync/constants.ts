export { TINYBASE_PARTYKIT_PARTY } from './partykit-parties';

export const TINYBASE_LOCAL_DB_NAME = 'adameter-tinybase';

export const STORE_VALUE_CURRENCY = 'currency';
export const STORE_VALUE_DEV_MODE = 'devMode';
export const STORE_VALUE_LOCATION_TRACKING = 'locationTracking';
export const STORE_VALUE_PROFILE = 'profile';
export const STORE_VALUE_SELECTED_PROFILE_ID = 'selectedProfileId';
export const STORE_VALUE_TIME_FORMAT = 'timeFormat';
export const STORE_VALUE_UNIT_SYSTEM = 'unitSystem';

export const TABLE_IDS = {
	ACTIVE_SESSIONS: 'activeSessions',
	DIAPER_CHANGES: 'diaperChanges',
	DIAPER_PRODUCT_VISIBILITY: 'diaperProductVisibility',
	DIAPER_PRODUCTS: 'diaperProducts',
	DIAPER_PURCHASES: 'diaperPurchases',
	EVENTS: 'events',
	FEEDING_SESSIONS: 'feedingSessions',
	GROWTH_MEASUREMENTS: 'growthMeasurements',
	PROFILES: 'profiles',
	PUMPING_SESSIONS: 'pumpingSessions',
	TEETHING: 'teething',
} as const;

export const ROW_ORDER_CELL = 'order';
