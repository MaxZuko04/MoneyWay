// Backup file format.
//   v1: budgets hold { id, month, limits }
//   v2: budgets also hold rollover: { [categoryId]: true } (CR-001)
export const BACKUP_VERSION = 2;

/** Brings the data of an older backup up to the current format. */
export function migrateBackup(backup) {
  const version = backup.version || 1;
  if (version > BACKUP_VERSION) throw new Error('This backup was made by a newer version of the app.');
  if (version === BACKUP_VERSION) return backup.data;
  return { ...backup.data, budgets: (backup.data.budgets || []).map((b) => ({ ...b, rollover: b.rollover || {} })) };
}
