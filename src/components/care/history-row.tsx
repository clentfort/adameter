import type { ReactNode } from 'react';
import type { Tone } from './choice';
import { cn } from 'cn';
import { fbs } from 'fbtee';
import { EllipsisVertical, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LocationMap } from '@/components/location-map';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import styles from './care.module.css';

/**
 * One entry of a history list. The tile says what it was before anything is
 * read; tapping the row edits it.
 */
export function HistoryRow({
	details,
	location,
	notes,
	onDelete,
	onEdit,
	outline,
	testId,
	tile,
	time,
	title,
	tone,
}: {
	details?: ReactNode;
	location?: { latitude?: number; longitude?: number };
	notes?: ReactNode;
	onDelete: () => void;
	onEdit: () => void;
	outline?: boolean;
	testId: string;
	tile: ReactNode;
	time: string;
	title: ReactNode;
	tone: Tone;
}) {
	const [showMap, setShowMap] = useState(false);
	const latitude = location?.latitude;
	const longitude = location?.longitude;
	const hasLocation = latitude !== undefined && longitude !== undefined;

	return (
		<div className={styles.row} data-testid={testId}>
			<div className="flex items-center">
				<button
					className="flex min-h-17 min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-3 text-start"
					onClick={onEdit}
					type="button"
				>
					<span
						aria-hidden="true"
						className={cn(styles.tile, styles[tone], outline && styles.outline)}
					>
						{tile}
					</span>
					<span className="min-w-0 flex-1">
						<span className="block text-base leading-snug font-semibold wrap-anywhere">
							{title}
						</span>
						{details && (
							<span className="block text-sm leading-snug wrap-anywhere text-muted-foreground">
								{details}
							</span>
						)}
					</span>
					<span className="shrink-0 text-base font-medium tabular-nums">
						{time}
					</span>
				</button>
				<DropdownMenu>
					<DropdownMenuTrigger
						className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
						data-testid="history-entry-actions"
					>
						<EllipsisVertical aria-hidden="true" className="size-5" />
						<span className="sr-only">
							<fbt desc="Open actions menu">Actions</fbt>
						</span>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-auto min-w-40">
						{hasLocation && (
							<DropdownMenuItem
								className="min-h-11"
								onClick={() => setShowMap(!showMap)}
							>
								<MapPin />
								{showMap ? (
									<fbt desc="Button label to hide location map">Hide Map</fbt>
								) : (
									<fbt desc="Button label to show location map">Show Map</fbt>
								)}
							</DropdownMenuItem>
						)}
						<DropdownMenuItem className="min-h-11" onClick={onEdit}>
							<Pencil />
							<fbt common>Edit</fbt>
						</DropdownMenuItem>
						<DropdownMenuItem
							className="min-h-11"
							onClick={onDelete}
							variant="destructive"
						>
							<Trash2 />
							<fbt common>Delete</fbt>
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			{notes && (
				<div className="pr-4 pb-3 pl-17 text-sm text-muted-foreground">
					{notes}
				</div>
			)}
			{showMap && hasLocation && (
				<div aria-label={fbs('Location', 'Accessible label of an entry map')}>
					<LocationMap latitude={latitude} longitude={longitude} />
				</div>
			)}
		</div>
	);
}
