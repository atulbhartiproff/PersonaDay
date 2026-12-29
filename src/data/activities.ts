import type { SQLiteBindValue } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { read, write } from './database';
import type { Activity, ActivityDetail, Attachment, Mention } from '../domain/models';
import { dayBounds, streaks, weekStart } from '../domain/dates';
import { getDateKey } from '../utils/calendar';

export const activitySort = {
  Newest: 'occurred DESC', Oldest: 'occurred ASC', Modified: 'modified DESC',
  Created: 'created DESC', Title: 'title IS NULL, title COLLATE NOCASE ASC',
} as const;

export type ActivityFilters = {
  search?: string; from?: string; to?: string; category?: string; tags?: string[]; mood?: string;
  person?: string; image?: boolean; audio?: boolean; favourite?: boolean; pinned?: boolean;
  sort?: keyof typeof activitySort;
};
export type FeedEntry = Activity & { image: string | null; audio: number; tags: string; people: string; links: string };

export function listActivities(filters: ActivityFilters, offset: number, limit: number) {
  const clauses: string[] = [];
  const values: SQLiteBindValue[] = [];
  function add(sql: string, value?: SQLiteBindValue) {
    clauses.push(sql);
    if (value !== undefined) values.push(value);
  }
  if (filters.search?.trim()) {
    const term = filters.search.trim();
    add(`(instr(lower(coalesce(title,'') || ' ' || body || ' ' || coalesce(category,'')), lower(?)) > 0
      OR EXISTS (SELECT 1 FROM activity_tags t WHERE t.activity_id=a.id AND instr(lower(t.tag), lower(?)) > 0)
      OR EXISTS (SELECT 1 FROM activity_mentions m LEFT JOIN people p ON p.id=m.person_id
        WHERE m.activity_id=a.id AND instr(lower(m.label || ' ' || coalesce(p.name,'') || ' ' || coalesce(p.nickname,'')), lower(?)) > 0))`, term);
    values.push(term, term);
  }
  if (filters.from) add('occurred >= ?', dayBounds(filters.from)[0]);
  if (filters.to) add('occurred < ?', dayBounds(filters.to)[1]);
  if (filters.category) add('category = ? COLLATE NOCASE', filters.category);
  if (filters.mood) add('mood = ? COLLATE NOCASE', filters.mood);
  if (filters.person) add('EXISTS (SELECT 1 FROM activity_mentions WHERE activity_id=a.id AND person_id=?)', filters.person);
  for (const tag of filters.tags ?? []) add('EXISTS (SELECT 1 FROM activity_tags WHERE activity_id=a.id AND tag=? COLLATE NOCASE)', tag);
  if (filters.image) add("EXISTS (SELECT 1 FROM activity_attachments WHERE activity_id=a.id AND kind='image')");
  if (filters.audio) add("EXISTS (SELECT 1 FROM activity_attachments WHERE activity_id=a.id AND kind='audio')");
  if (filters.favourite) add('favourite=1');
  if (filters.pinned) add('pinned=1');

  return read(db => db.getAllAsync<FeedEntry>(`
    SELECT a.*,
      (SELECT file FROM activity_attachments WHERE activity_id=a.id AND kind='image' ORDER BY rowid LIMIT 1) AS image,
      (SELECT count(*) FROM activity_attachments WHERE activity_id=a.id AND kind='audio') AS audio,
      COALESCE((SELECT group_concat(tag, ' · ') FROM activity_tags WHERE activity_id=a.id), '') AS tags,
      COALESCE((SELECT group_concat(DISTINCT coalesce(p.name,m.label)) FROM activity_mentions m
        LEFT JOIN people p ON p.id=m.person_id WHERE m.activity_id=a.id), '') AS people,
      (SELECT json_group_array(json_object('id',p.id,'name',p.name)) FROM people p
        WHERE p.id IN (SELECT person_id FROM activity_mentions WHERE activity_id=a.id)) AS links
    FROM activities a ${clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''}
    ORDER BY pinned DESC, ${activitySort[filters.sort ?? 'Newest']}, id LIMIT ? OFFSET ?`,
    ...values, limit, offset));
}

export function getActivity(id: string): Promise<ActivityDetail | null> {
  return read(async db => {
    const entry = await db.getFirstAsync<Activity>('SELECT * FROM activities WHERE id=?', id);
    if (!entry) return null;
    const tags = await db.getAllAsync<{ tag: string }>('SELECT tag FROM activity_tags WHERE activity_id=? ORDER BY tag', id);
    const attachments = await db.getAllAsync<Attachment>('SELECT id,kind,file,duration FROM activity_attachments WHERE activity_id=? ORDER BY rowid', id);
    const mentions = await db.getAllAsync<Mention>('SELECT person_id,start,label FROM activity_mentions WHERE activity_id=? ORDER BY start', id);
    return { ...entry, tags: tags.map(row => row.tag), attachments, mentions };
  });
}

export type ActivityInput = Omit<ActivityDetail, 'id' | 'created' | 'modified'>;

export function saveActivity(input: ActivityInput, id?: string) {
  const { title, body, occurred, mood, category, favourite, pinned, tags, attachments, mentions } = input;
  if (!title?.trim() && !body.trim() && !attachments.length) throw new Error('Add a title, journal text, image, or recording.');
  if (!Number.isFinite(occurred)) throw new Error('Enter a valid activity date.');
  const key = id ?? randomUUID();
  return write(async db => {
    const now = Date.now();
    if (category) await db.runAsync('INSERT OR IGNORE INTO categories VALUES (?)', category);
    if (id) {
      const result = await db.runAsync(`UPDATE activities SET title=?,body=?,occurred=?,mood=?,category=?,favourite=?,pinned=?,modified=? WHERE id=?`,
        title, body, occurred, mood, category, favourite, pinned, now, id);
      if (!result.changes) throw new Error('This entry no longer exists.');
    } else {
      await db.runAsync('INSERT INTO activities (id,title,body,occurred,mood,category,favourite,pinned,created,modified) VALUES (?,?,?,?,?,?,?,?,?,?)',
        key, title, body, occurred, mood, category, favourite, pinned, now, now);
    }
    await db.runAsync('DELETE FROM activity_tags WHERE activity_id=?', key);
    await db.runAsync('DELETE FROM activity_attachments WHERE activity_id=?', key);
    await db.runAsync('DELETE FROM activity_mentions WHERE activity_id=?', key);
    for (const tag of tags) {
      await db.runAsync('INSERT OR IGNORE INTO tags VALUES (?)', tag);
      await db.runAsync('INSERT OR IGNORE INTO activity_tags VALUES (?,?)', key, tag);
    }
    for (const { id: attachment, kind, file, duration } of attachments) {
      await db.runAsync('INSERT INTO activity_attachments VALUES (?,?,?,?,?)', attachment, key, kind, file, duration);
    }
    for (const { person_id, start, label } of mentions) {
      if (body.slice(start, start + label.length) !== label) continue;
      await db.runAsync('INSERT INTO activity_mentions VALUES (?,(SELECT id FROM people WHERE id=?),?,?)', key, person_id, start, label);
    }
    return key;
  });
}

export const deleteActivity = (id: string) => write(db => db.runAsync('DELETE FROM activities WHERE id=?', id));
export const activityOptions = () => read(async db => ({
  categories: (await db.getAllAsync<{ name: string }>('SELECT name FROM categories ORDER BY name')).map(row => row.name),
  tags: (await db.getAllAsync<{ name: string }>('SELECT name FROM tags ORDER BY name')).map(row => row.name),
  moods: (await db.getAllAsync<{ mood: string }>('SELECT DISTINCT mood FROM activities WHERE mood IS NOT NULL ORDER BY mood')).map(row => row.mood),
}));

export function monthCounts(first: string, next: string) {
  return read(db => db.getAllAsync<{ day: string; count: number }>(`
    SELECT date(occurred/1000,'unixepoch','localtime') day,count(*) count FROM activities
    WHERE occurred>=? AND occurred<? GROUP BY day`, dayBounds(first)[0], dayBounds(next)[0]));
}

export function journalStats(today: string) {
  return read(async db => {
    const totals = await db.getFirstAsync<{ total: number; week: number; month: number }>(`
      SELECT count(*) total, count(CASE WHEN occurred>=? AND occurred<? THEN 1 END) week,
      count(CASE WHEN occurred>=? AND occurred<? THEN 1 END) month FROM activities`,
      dayBounds(weekStart(today))[0], dayBounds(today)[1], dayBounds(today.slice(0, 8) + '01')[0], dayBounds(today)[1]);
    const days = await db.getAllAsync<{ day: string }>("SELECT DISTINCT date(occurred/1000,'unixepoch','localtime') day FROM activities");
    const popular = await db.getAllAsync<{ groupName: string; name: string; count: number }>(`
      SELECT 'Moods' groupName,mood name,count(*) count FROM activities WHERE mood IS NOT NULL GROUP BY mood
      UNION ALL SELECT 'Categories',category,count(*) FROM activities WHERE category IS NOT NULL GROUP BY category
      UNION ALL SELECT 'Tags',tag,count(*) FROM activity_tags GROUP BY tag ORDER BY count DESC,name`);
    return { totals, ...streaks(days.map(row => row.day), today), popular };
  });
}

export const activityDay = (entry: Activity) => getDateKey(new Date(entry.occurred));
