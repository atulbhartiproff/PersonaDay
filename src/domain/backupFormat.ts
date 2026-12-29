import { appearanceKey, readAppearance } from './appearance';
import { migrations, tables } from '../data/schema';

export const backupMagic = 0x50444159; // PDAY
export const backupVersion = 1;
export const maxHeader = 32 * 1024 * 1024;
export const prefixSize = 40;

export type Value = string | number | null;
export type BackupRow = Record<string, Value>;
export type BackupRows = Record<(typeof tables)[number], BackupRow[]>;
export type MediaManifest = { name: string; size: number; digest: string };
export type BackupManifest = { version: number; schema: number; rows: BackupRows; media: MediaManifest[] };

export const safeMediaName = (name: string) => /^[a-zA-Z0-9_-]{1,80}\.[a-zA-Z0-9]{1,10}$/.test(name);

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function fail(): never {
  throw new Error('The selected file is not a valid PersonaDay backup.');
}

export function encodeManifest(manifest: BackupManifest) {
  // Escaping non-ASCII keeps the manifest portable across native JS runtimes.
  const text = JSON.stringify(manifest).replace(/[^\x20-\x7e]/g, character =>
    '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));
  if (text.length > maxHeader) throw new Error('This diary exceeds the backup metadata size limit.');
  return Uint8Array.from(text, character => character.charCodeAt(0));
}

export function decodeManifest(bytes: Uint8Array, payloadSize: number): BackupManifest {
  const parts: string[] = [];
  for (let index = 0; index < bytes.length; index += 8192) {
    parts.push(String.fromCharCode(...bytes.subarray(index, index + 8192)));
  }
  let value: unknown;
  try { value = JSON.parse(parts.join('')); } catch { fail(); }
  if (!object(value) || !object(value.rows) || !Array.isArray(value.media)) fail();
  if (value.version !== backupVersion || value.schema !== migrations.length) throw new Error('This backup format or schema version is unsupported.');
  const rows = value.rows;
  if (Object.keys(rows).length !== tables.length) fail();
  for (const table of tables) {
    const items = rows[table];
    if (!Array.isArray(items) || items.some(item => !object(item) || Object.values(item).some(
      leaf => leaf !== null && typeof leaf !== 'string' && (typeof leaf !== 'number' || !Number.isSafeInteger(leaf)),
    ))) fail();
  }
  const names = new Set<string>();
  let size = 0;
  for (const media of value.media) {
    if (!object(media) || typeof media.name !== 'string' || !safeMediaName(media.name) || names.has(media.name)
      || typeof media.size !== 'number' || !Number.isSafeInteger(media.size) || media.size <= 0
      || typeof media.digest !== 'string' || !/^[0-9a-f]{64}$/.test(media.digest)) fail();
    names.add(media.name);
    size += media.size;
  }
  if (size !== payloadSize) fail();
  const manifest = value as unknown as BackupManifest;
  const wallpaper = readAppearance(manifest.rows.app_settings.find(row => row.key === appearanceKey)?.value)?.wallpaper;
  const referenced = new Set([
    ...(wallpaper ? [wallpaper] : []),
    ...manifest.rows.activity_attachments.map(row => row.file),
    ...manifest.rows.people.flatMap(row => row.photo === null ? [] : [row.photo]),
  ]);
  if (referenced.size !== names.size || [...referenced].some(name => typeof name !== 'string' || !names.has(name))) fail();
  return manifest;
}
