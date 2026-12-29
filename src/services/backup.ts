import { appearanceKey, readAppearance } from '../domain/appearance';
import { File, Paths, type FileHandle } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { CryptoDigestAlgorithm, digest, randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { read, write } from '../data/database';
import { migrations, tables } from '../data/schema';
import { backupMagic, backupVersion, decodeManifest, encodeManifest, maxHeader, prefixSize, type BackupRow, type BackupRows, type MediaManifest } from '../domain/backupFormat';
import { validDay } from '../domain/dates';
import { getDateKey } from '../utils/calendar';
import { reminderKeys, validReminder } from '../data/preferences';
import { collectMedia, discardMedia, mediaFile, referencedMedia, releaseMedia, reserveMedia } from './media';

const block = 256 * 1024;
const draftKey = '@persona/activity-draft-v1';
type Progress = (message: string) => void;

async function exactRead(handle: FileHandle, size: number) {
  const bytes = await handle.readBytes(size);
  if (bytes.byteLength !== size) throw new Error('The backup file is truncated.');
  return bytes;
}

async function transfer(source: FileHandle, target: FileHandle, size: number) {
  let remaining = size;
  while (remaining > 0) {
    const bytes = await exactRead(source, Math.min(block, remaining));
    await target.writeBytes(bytes);
    remaining -= bytes.byteLength;
  }
}

export async function exportBackup(progress: Progress) {
  if (!await Sharing.isAvailableAsync()) throw new Error('The native share sheet is unavailable.');
  const archive = new File(Paths.cache, `PersonaDay-${getDateKey(new Date())}-${randomUUID().slice(0, 8)}.pday`);
  try {
    await read(async db => {
      progress('Reading your diary…');
      const rows = {} as BackupRows;
      for (const table of tables) rows[table] = await db.getAllAsync<BackupRow>(`SELECT * FROM ${table}`);
      const media: MediaManifest[] = [];
      const names = await referencedMedia(db);
      for (const [index, name] of names.entries()) {
        progress(`Checking media ${index + 1} of ${names.length}…`);
        const file = mediaFile(name);
        if (!file.exists || !file.size) throw new Error('One or more attachments are missing. Remove unavailable files before exporting.');
        media.push({ name, size: file.size, digest: await file.digest('SHA-256') });
      }
      const bytes = encodeManifest({ version: backupVersion, schema: migrations.length, rows, media });
      const prefix = new Uint8Array(prefixSize);
      const header = new DataView(prefix.buffer);
      header.setUint32(0, backupMagic);
      header.setUint32(4, bytes.length);
      prefix.set(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes)), 8);
      archive.create();
      const output = archive.open();
      try {
        await output.writeBytes(prefix);
        await output.writeBytes(bytes);
        for (const [index, item] of media.entries()) {
          progress(`Exporting media ${index + 1} of ${media.length}…`);
          const input = mediaFile(item.name).open();
          try { await transfer(input, output, item.size); } finally { input.close(); }
        }
      } finally { output.close(); }
    });
    progress('Opening the share sheet…');
    await Sharing.shareAsync(archive.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Save PersonaDay backup' });
  } finally {
    if (archive.exists) archive.delete();
  }
}

export async function pickBackup() {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  return result.canceled ? null : new File(result.assets[0].uri);
}

function validateRows(rows: BackupRows) {
  for (const row of rows.people) {
    if (row.birthday !== null && (typeof row.birthday !== 'string' || !validDay(row.birthday))) throw new Error('A profile has an invalid birthday.');
  }
  for (const row of rows.daily_tarot_readings) {
    if (typeof row.day !== 'string' || !validDay(row.day)) throw new Error('A reading has an invalid calendar date.');
  }
  const bodies = new Map(rows.activities.map(row => [row.id, row.body]));
  const ranges = new Map<unknown, number>();
  const sorted = [...rows.activity_mentions].sort((a, b) => Number(a.start) - Number(b.start));
  for (const row of sorted) {
    const body = bodies.get(row.activity_id);
    if (typeof body !== 'string' || typeof row.start !== 'number' || typeof row.label !== 'string' || !row.label.startsWith('@')
      || row.start < (ranges.get(row.activity_id) ?? 0) || body.slice(row.start, row.start + row.label.length) !== row.label) {
      throw new Error('The backup contains invalid mention ranges.');
    }
    ranges.set(row.activity_id, row.start + row.label.length);
  }
  const keys = new Set<string>(reminderKeys.map(key => `reminder:${key}`));
  for (const item of rows.app_settings) {
    if (item.key === appearanceKey && readAppearance(item.value)) continue;
    if (item.key === 'activity:sort' && ['Newest','Oldest','Modified','Created','Title'].includes(String(item.value))) continue;
    if (item.key === 'tarot:animate' && (item.value === 'true' || item.value === 'false')) continue;
    if (typeof item.key !== 'string' || !keys.has(item.key) || typeof item.value !== 'string' || !validReminder(JSON.parse(item.value))) {
      throw new Error('The backup contains an unsupported preference.');
    }
  }
}

export async function restoreBackup(file: File, progress: Progress) {
  const staged = new Map<string, File>();
  let committed = false;
  const input = file.open();
  try {
    progress('Validating the backup…');
    const prefix = await exactRead(input, prefixSize);
    const header = new DataView(prefix.buffer, prefix.byteOffset, prefix.byteLength);
    const length = header.getUint32(4);
    if (header.getUint32(0) !== backupMagic || !length || length > maxHeader || length > (input.size ?? 0) - prefixSize) {
      throw new Error('This file does not have a valid PersonaDay backup header.');
    }
    const bytes = await exactRead(input, length);
    const checksum = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes));
    if (checksum.some((value, index) => value !== prefix[index + 8])) throw new Error('Backup metadata failed its integrity check.');
    const { rows, media } = decodeManifest(bytes, (input.size ?? 0) - prefixSize - length);
    validateRows(rows);
    for (const [index, item] of media.entries()) {
      progress(`Restoring media ${index + 1} of ${media.length}…`);
      const target = reserveMedia(item.name.split('.').at(-1)!);
      staged.set(item.name, target);
      target.create();
      const output = target.open();
      try { await transfer(input, output, item.size); } finally { output.close(); }
      if (target.size !== item.size || await target.digest('SHA-256') !== item.digest) {
        throw new Error('A media file failed its integrity check.');
      }
    }

    progress('Restoring journal records…');
    await write(async db => {
      for (const table of [...tables].reverse()) await db.runAsync(`DELETE FROM ${table}`);
      for (const table of tables) {
        const columns = await db.getAllAsync<{ name: string; type: string }>(`PRAGMA table_info(${table})`);
        const statement = await db.prepareAsync(`INSERT INTO ${table} (${columns.map(column => column.name).join(',')})
          VALUES (${columns.map(() => '?').join(',')})`);
        try {
          for (const row of rows[table]) {
            if (Object.keys(row).length !== columns.length || columns.some(column => !Object.hasOwn(row, column.name)
              || (row[column.name] !== null && typeof row[column.name] !== (column.type === 'INTEGER' ? 'number' : 'string')))) {
              throw new Error('Backup records do not match the supported schema.');
            }
            if (table === 'activity_attachments') row.file = staged.get(String(row.file))!.name;
            if (table === 'people' && row.photo !== null) row.photo = staged.get(String(row.photo))!.name;
            if (table === 'app_settings' && row.key === appearanceKey) {
              const appearance = readAppearance(row.value)!;
              if (appearance.wallpaper) row.value = JSON.stringify({ ...appearance, wallpaper: staged.get(appearance.wallpaper)!.name });
            }
            await statement.executeAsync(...columns.map(column => row[column.name]));
          }
        } finally { await statement.finalizeAsync(); }
      }
      if (await db.getFirstAsync('PRAGMA foreign_key_check')) throw new Error('The backup contains broken data references.');
    });
    committed = true;
  } finally {
    input.close();
    for (const target of staged.values()) {
      if (committed) releaseMedia(target.name);
      else discardMedia(target);
    }
  }
  // Drafts are outside the backup and may contain references to the previous diary.
  return clearReplacedFiles();
}

export async function eraseDiary() {
  await write(async db => {
    for (const table of [...tables].reverse()) await db.runAsync(`DELETE FROM ${table}`);
  });
  return clearReplacedFiles();
}

async function clearReplacedFiles() {
  const results = await Promise.allSettled([AsyncStorage.removeItem(draftKey), collectMedia()]);
  const failures = results.filter(result => result.status === 'rejected');
  for (const failure of failures) console.warn('PersonaDay cleanup:', failure.reason);
  return failures.length === 0;
}
