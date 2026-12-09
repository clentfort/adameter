import type { Cell, Content, Store, Tables, Values } from 'tinybase';
import type { MigrationRegistry } from 'tinybase-schema-migrations';
import { migrateContent, VERSION_TABLE_ID } from 'tinybase-schema-migrations';
import { MIGRATION_REGISTRY } from '@/lib/migrations/registry';
import { sanitizeImportedRow } from '@/lib/tinybase-sync/entity-row-schemas';
import { fromCsv } from './csv';
import { VALUES_EXPORT_FILE_NAME } from './export';
import { extractFiles } from './zip';

export { NewerDataVersionError as NewerBackupError } from 'tinybase-schema-migrations';

type CsvImportRow = {
	id?: unknown;
	valueJson?: unknown;
};

function isCellValue(value: unknown): value is Cell {
	return (
		typeof value === 'boolean' ||
		typeof value === 'number' ||
		typeof value === 'string'
	);
}

function parseValueFromJson(valueJson: unknown) {
	if (typeof valueJson !== 'string' || valueJson.length === 0) {
		return undefined;
	}

	try {
		const parsedValue = JSON.parse(valueJson) as unknown;
		return isCellValue(parsedValue) ? parsedValue : undefined;
	} catch {
		return undefined;
	}
}

function readValues(rows: CsvImportRow[], values: Values) {
	for (const row of rows) {
		const valueId = row.id;
		if (typeof valueId !== 'string' || valueId.length === 0) {
			continue;
		}

		const parsedValue = parseValueFromJson(row.valueJson);
		if (parsedValue !== undefined) {
			values[valueId] = parsedValue;
		}
	}
}

function readTable(rows: CsvImportRow[]): Tables[string] {
	const table: Tables[string] = {};
	for (const row of rows) {
		const rowId = row.id;
		if (
			(typeof rowId !== 'string' && typeof rowId !== 'number') ||
			String(rowId).length === 0
		) {
			continue;
		}

		const cells: Record<string, Cell> = {};
		for (const [cellId, cellValue] of Object.entries(row)) {
			// Empty CSV fields are cells the row did not have.
			if (cellId === 'id' || !isCellValue(cellValue) || cellValue === '') {
				continue;
			}
			cells[cellId] = cellValue;
		}
		if (Object.keys(cells).length > 0) {
			table[String(rowId)] = cells;
		}
	}
	return table;
}

/** Reads a backup ZIP into store content, as the exporting app version wrote it. */
export async function readBackupContent(file: File): Promise<Content> {
	const files = await extractFiles(file);
	const tables: Tables = {};
	const values: Values = {};

	for (const { content, name } of files) {
		const rows = fromCsv(content) as CsvImportRow[];
		if (name === VALUES_EXPORT_FILE_NAME) {
			readValues(rows, values);
		} else {
			tables[name] = readTable(rows);
		}
	}

	return [tables, values];
}

/**
 * Imports a backup from any app version. Old data is migrated to the current
 * shape before it is validated and written. Throws a NewerBackupError for
 * backups of a newer app version, without changing the store.
 */
export const importZipIntoStore = async (
	store: Store,
	file: File,
	registry: MigrationRegistry = MIGRATION_REGISTRY,
): Promise<void> => {
	const [tables, values] = migrateContent(
		await readBackupContent(file),
		registry,
	);

	store.transaction(() => {
		for (const [valueId, value] of Object.entries(values)) {
			store.setValue(valueId, value);
		}

		for (const [tableId, table] of Object.entries(tables)) {
			// The store keeps its own data version.
			if (tableId === VERSION_TABLE_ID) {
				continue;
			}

			for (const [rowId, row] of Object.entries(table)) {
				const sanitizedRow = sanitizeImportedRow(tableId, row);
				if (sanitizedRow === null) {
					continue;
				}

				if (sanitizedRow) {
					store.setRow(tableId, rowId, sanitizedRow);
					continue;
				}

				for (const [cellId, cellValue] of Object.entries(row)) {
					store.setCell(tableId, rowId, cellId, cellValue);
				}
			}
		}
	});
};
