import type { Content } from 'tinybase';
import type { Migration } from 'tinybase-schema-migrations';
import { createStore } from 'tinybase';
import { expect } from 'vitest';

/**
 * Runs a migration on `content` and returns the result. Runs it a second
 * time to check it is idempotent, as every migration must be.
 */
export function migrate(migration: Migration, content: Content): Content {
	const store = createStore().setContent(content);
	migration.migrate(store);
	const once = store.getContent();
	migration.migrate(store);
	expect(store.getContent()).toEqual(once);
	return once;
}
