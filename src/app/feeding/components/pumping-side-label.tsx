import type { PumpingSide } from '@/types/pumping';

export default function PumpingSideLabel({ side }: { side: PumpingSide }) {
	return side === 'left' ? (
		<fbt desc="Pumping side: the left breast">Left</fbt>
	) : (
		<fbt desc="Pumping side: the right breast">Right</fbt>
	);
}
