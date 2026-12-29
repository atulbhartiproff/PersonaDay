import { read, write } from './database';
import type { Attachment } from '../domain/models';

const vocabularies = {
  categories: { child: 'activities', key: 'category' },
  tags: { child: 'activity_tags', key: 'tag' },
  relationship_categories: { child: 'people', key: 'category' },
} as const;
export type Vocabulary = keyof typeof vocabularies;

export const listNames = (table: Vocabulary) => read(db => db.getAllAsync<{ name: string }>(
  `SELECT name FROM ${table} ORDER BY name COLLATE NOCASE`));

export function saveName(table: Vocabulary, value: string, previous?: string) {
  const name = value.trim();
  if (!name || (table === 'tags' && name.includes(','))) throw new Error('Enter a name. Tag names cannot contain commas.');
  if (name === previous) return Promise.resolve();
  const { child, key } = vocabularies[table];
  return write(async db => {
    const existing = await db.getFirstAsync<{ name: string }>(`SELECT name FROM ${table} WHERE name=?`, name);
    if (existing && existing.name !== previous) throw new Error('That name is already in use.');
    if (previous) {
      await db.execAsync('PRAGMA defer_foreign_keys = ON;');
      const result = await db.runAsync(`UPDATE ${table} SET name=? WHERE name=?`, name, previous);
      if (!result.changes) throw new Error('That label no longer exists.');
      await db.runAsync(`UPDATE ${child} SET ${key}=? WHERE ${key}=? COLLATE NOCASE`, name, previous);
    } else await db.runAsync(`INSERT INTO ${table} VALUES (?)`, name);
  });
}

export function removeName(table: Vocabulary, name: string) {
  const { child, key } = vocabularies[table];
  return write(async db => {
    const unlink = table === 'tags' ? `DELETE FROM ${child}` : `UPDATE ${child} SET ${key}=NULL`;
    await db.runAsync(`${unlink} WHERE ${key}=? COLLATE NOCASE`, name);
    await db.runAsync(`DELETE FROM ${table} WHERE name=?`, name);
  });
}

export const listAttachments = (limit: number) => read(db => db.getAllAsync<Attachment & { activity_id: string; title: string | null }>(`
  SELECT att.id,att.file,att.kind,att.duration,att.activity_id,a.title FROM activity_attachments att
  JOIN activities a ON att.activity_id=a.id ORDER BY a.occurred DESC,att.id LIMIT ?`, limit));

export function removeAttachment(id: string) {
  return write(async db => {
    const result = await db.runAsync(`DELETE FROM activity_attachments WHERE id=? AND EXISTS (
      SELECT 1 FROM activities a WHERE a.id=activity_attachments.activity_id AND
      (length(trim(coalesce(a.title,'')))>0 OR length(trim(a.body))>0 OR EXISTS
        (SELECT 1 FROM activity_attachments other WHERE other.activity_id=a.id AND other.id<>?))
      )`, id, id);
    if (!result.changes) throw new Error('Add text or another attachment to the entry before removing its only content.');
  });
}

export const resetPreferences = () => write(db => db.runAsync('DELETE FROM app_settings'));
