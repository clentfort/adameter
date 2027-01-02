export default function GrowthSaveFailure() {
	return (
		<p className="text-sm text-destructive" role="alert">
			<fbt desc="Error shown when a child or an existing care entry has changed or is no longer available for saving">
				This entry or child is no longer available for this change. Check the
				child and try again.
			</fbt>
		</p>
	);
}
