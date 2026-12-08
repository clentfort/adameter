import { useLatestBreastFeedingSession } from '@/hooks/use-feeding-sessions';

// Bottle feeds don't count: the suggestion is about which breast to offer.
export function useNextBreast() {
	const latestBreastFeedingSession = useLatestBreastFeedingSession();

	if (!latestBreastFeedingSession) return 'left';
	return latestBreastFeedingSession.breast === 'left' ? 'right' : 'left';
}
