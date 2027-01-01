export default function ChartExclusionNote({
	primary,
	secondary,
}: {
	primary: boolean;
	secondary: boolean;
}) {
	if (!primary && !secondary) return null;

	return (
		<div className="space-y-1 text-xs text-muted-foreground">
			{primary && (
				<p>
					<fbt desc="Chart footnote for days excluded in the selected date range">
						* Day excluded in the selected period.
					</fbt>
				</p>
			)}
			{secondary && (
				<p>
					<fbt desc="Chart footnote for the matching days excluded in the earlier comparison date range">
						† The matching day in the comparison period was excluded.
					</fbt>
				</p>
			)}
		</div>
	);
}
