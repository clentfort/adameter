# tinybase-schema-migrations

Data migrations for a TinyBase store that is synced between devices which may
run different app versions and stay offline for a long time.

The app's migrations live in `src/lib/migrations/steps/`, registered in
`src/lib/migrations/registry.ts`.

## How it works

- **Migrations are idempotent shape conversions.** There is no reliable record
  of what was converted, and devices on old app versions can write old shapes at
  any time. So every migration runs on every load, server snapshot merge, synced
  change and backup import, and only touches data still in the old shape.
  Running it on migrated data changes nothing.
- **Migrations are deterministic.** New rows get ids derived from the data
  (`estimated-<productId>`, `feeding:<profileId>`), never random ids. Two
  devices migrating the same data offline write the same cells, so the CRDT
  merge has no duplicates.
- **Planned on a copy, applied in one transaction.** The declared tables and
  values are copied into a scratch store, all migrations run there and the
  difference is applied to the real store in a single transaction. A throwing
  migration leaves the real store untouched.
- **Migrated cells are as old as their source.** In a MergeableStore every
  migrated cell gets a timestamp just after the data it was derived from: the
  newest cell of its row (and any value the same migration changed), or, for a
  new row, everything its migration changed. A migration moving a row can call
  `trackRowSource(tableId, newId, oldId)` so that the new row instead inherits
  the source row's individual cell stamps, including deletions. So an edit made
  elsewhere after that data was written wins the merge, even when a device that
  was offline migrates its old copy later. Changes that lose against newer data
  on the device, like re-adding a row deleted since, are left out. The stamps
  keep the client part of the source timestamp, so devices migrating the same
  data write identical cells. Data with nothing to derive a timestamp from is
  written with the current time.
- **Old data written later is migrated again.** If an old app writes the old
  shape after the migration, its timestamp is newer, `watch` sees the old shape
  and migrates it again with timestamps after that write.
- **Data version.** Every run stamps the latest version as a row in the
  `migrationVersions` table. Rows are only added, so a merge keeps the highest
  version. An app that finds a version above its own stops with "Update
  required" instead of working on data it does not understand. Exports include
  the table, so imports can reject backups from newer app versions.

## App versions from before this system

Those versions run each of their own migrations that has no row in the
`_migrations` table, and one of them deletes tables and values it doesn't know.
After every successful run the app marks all of them as applied
(`src/lib/migrations/legacy-migration-markers.ts`).

This is temporary: delete it with the migrations of the same date, one month
after release. The marker rows already written stay in the data, so rooms opened
by this release in the meantime stay protected.

## Before data changes: the on-device copy

When a run would change data, the migrator first saves a backup to the
`adameter-migration-backups` IndexedDB database on the device: the full content
before the run, plus the list of changed cells with their old and new values.
Backups are never synced, so the server never holds a copy. If the backup cannot
be saved, nothing is migrated and the app shows the error screen.

Backups are temporary. `pruneBackups` deletes them after 31 days and keeps the 5
newest, plus the oldest backup taken before each migration version ran. The app
prunes on startup and after every backup it saves.

## Statuses in the app

| Status       | App behaviour                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| `ready`      | The app runs.                                                                                               |
| `failed`     | A migration threw. No migrated cell was written and the app stops; the user can retry or download the data. |
| `newer-data` | The data comes from a newer app version. The user is asked to reload to update.                             |

## Adding a migration

1. Add `src/lib/migrations/steps/NNN-name.ts` exporting a `Migration` with the
   next `version`, today's `createdAt` and every table and value it reads or
   writes in `tables` and `values`.
2. Make it idempotent and deterministic (see above). Read cells defensively:
   imported backups may hold numbers as text. Don't import app code: copy the
   table ids and helpers you need into the file, so the migration keeps working
   when the app changes (enforced by ESLint).
3. Append it to `MIGRATION_REGISTRY.migrations`.
4. Add `steps/NNN-name.test.ts`: test it on every old shape, on new data (no
   change), on unusable data and running twice.

## Deleting old migrations

A migration may be deleted once its `createdAt` is more than a month ago
(`isMigrationDeletable`). Remove it from the registry and raise
`baselineVersion` to its version, so the app's data version stays the same.

Data older than the oldest remaining migration is not rejected: the remaining
migrations still run on it, but the conversions of deleted migrations no longer
happen. Rows only those migrations could convert stay in the store unchanged and
are skipped by the app's row validation (and by backup imports).

## Revoking a buggy migration

If a released migration turns out to be buggy:

1. Remove it from `migrations` and add its version to `revokedVersions`.
2. Add a fixed migration with a new, higher version. It must also handle data in
   the shape from before the buggy migration.

On the next start, every device that ran the buggy migration reverts what that
run changed, using the change list in its backup: a row is restored only if none
of its changed cells were edited since. The reverted cells are new local writes,
so the fix reaches all devices and the server snapshot. The fixed migration then
runs on the restored data. No manual restore is needed, and the higher version
locks out devices still running the buggy release until they update.

A revert needs the backup of the device that ran the migration, so a buggy
migration has to be revoked within the backup lifetime (31 days).
