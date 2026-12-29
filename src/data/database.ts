import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { migrations } from './schema';

async function initialize() {
  const db = await openDatabaseAsync('personaday.sqlite');
  try {
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
    if (version > migrations.length) throw new Error('This diary requires a newer version of PersonaDay.');
    for (let index = version; index < migrations.length; index++) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(migrations[index]);
        await db.execAsync(`PRAGMA user_version = ${index + 1}`);
      });
    }
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

let database: Promise<SQLiteDatabase> | undefined;
let pending: Promise<unknown> = Promise.resolve();
let revision = 0;
const listeners = new Set<() => void>();

export const databaseRevision = () => revision;
export function subscribeDatabase(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// One connection and a shared queue prevent reads or unrelated writes from joining a transaction.
export function read<T>(operation: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  const result = pending.then(async () => {
    database ??= initialize().catch(error => {
      database = undefined;
      throw error;
    });
    return operation(await database);
  });
  pending = result.catch(() => undefined);
  return result;
}

export function write<T>(operation: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  return read(async db => {
    let result!: T;
    await db.withTransactionAsync(async () => { result = await operation(db); });
    revision++;
    listeners.forEach(listener => listener());
    return result;
  });
}
