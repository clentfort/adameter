import type { PumpingSide } from '@/types/pumping';

export default function PumpingSideLabel({ side }: { side: PumpingSide }) {
	switch (side) {
		case 'both': {
			return <fbt desc="Pumping side: both breasts at once">Both sides</fbt>;
		}
		case 'left': {
			return <fbt desc="Pumping side: the left breast">Left</fbt>;
		}
		case 'right': {
			return <fbt desc="Pumping side: the right breast">Right</fbt>;
		}
	}
}
