import { useState } from 'react';

type HistoryDialog<Edit, Delete> =
	| { type: 'closed' }
	| { entry: Edit; type: 'edit' }
	| { entry: Delete; type: 'delete' };

export function useHistoryDialog<Edit = string, Delete = string>() {
	const [dialog, setDialog] = useState<HistoryDialog<Edit, Delete>>({
		type: 'closed',
	});
	return {
		close: () => setDialog({ type: 'closed' }),
		confirmDelete: (entry: Delete) => setDialog({ entry, type: 'delete' }),
		dialog,
		edit: (entry: Edit) => setDialog({ entry, type: 'edit' }),
	};
}
