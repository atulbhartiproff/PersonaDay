import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { read } from '../data/database';
import { appearanceKey, readAppearance } from '../domain/appearance';
import { safeMediaName } from '../domain/backupFormat';

const directory = new Directory(Paths.document, 'diary-media');
const held = new Set<string>();

export function mediaFile(name: string) {
  if (!safeMediaName(name)) throw new Error('Invalid media filename.');
  return new File(directory, name);
}
export function mediaUri(name: string) {
  return mediaFile(name).uri;
}

export function reserveMedia(extension: string) {
  directory.create({ idempotent: true, intermediates: true });
  const name = `${randomUUID()}.${extension}`;
  const file = mediaFile(name);
  held.add(name);
  return file;
}
export function releaseMedia(name: string) {
  held.delete(name);
}
export function discardMedia(file: File) {
  try {
    if (file.exists) file.delete();
  } finally {
    releaseMedia(file.name);
  }
}

export async function importMedia(uri: string, extension: string) {
  const target = reserveMedia(extension);
  try {
    const source = new File(uri);
    if (!source.exists) throw new Error('The selected file is no longer available.');
    const size = source.size;
    if (!size) throw new Error('The selected file is empty.');
    await source.copy(target);
    if (!target.exists || target.size !== size) throw new Error('The file could not be copied completely.');
    return target.name;
  } catch (error) {
    discardMedia(target);
    throw error;
  }
}

export async function pickImages(source: 'camera' | 'library', multiple: boolean) {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Allow camera access in iOS or Android Settings to take a photo.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: multiple };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync({ ...options, allowsMultipleSelection: false })
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return [];
  const files: string[] = [];
  try {
    for (const asset of result.assets) {
      const extension = (asset.uri.split(/[?#]/)[0]).match(/\.([a-z\d]{1,8})$/i)?.[1]?.toLowerCase() ?? asset.fileName?.match(/\.([a-z\d]{1,8})$/i)?.[1]?.toLowerCase() ?? 'jpg';
      files.push(await importMedia(asset.uri, extension));
    }
    return files;
  } catch (error) {
    for (const file of files) discardMedia(mediaFile(file));
    throw error;
  }
}

export async function referencedMedia(db: Parameters<Parameters<typeof read>[0]>[0]) {
  const rows = await db.getAllAsync<{ file: string }>(
    'SELECT file FROM activity_attachments UNION SELECT photo FROM people WHERE photo IS NOT NULL');
  const preference = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', appearanceKey);
  const wallpaper = readAppearance(preference?.value)?.wallpaper;
  return [...new Set([...rows.map(row => row.file), ...(wallpaper ? [wallpaper] : [])])];
}

export function collectMedia() {
  return read(async db => {
    if (!directory.exists) return;
    const referenced = new Set(await referencedMedia(db));
    for (const file of directory.list()) {
      if (file instanceof File && safeMediaName(file.name) && !referenced.has(file.name) && !held.has(file.name)) file.delete();
    }
  });
}

export const mediaUsage = () => read(async db => {
  const files = await referencedMedia(db);
  let bytes = 0;
  let missing = 0;
  for (const name of files) {
    const file = mediaFile(name);
    if (file.exists) bytes += file.size ?? 0;
    else missing++;
  }
  return { bytes, missing, count: files.length };
});
