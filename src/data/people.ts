import { randomUUID } from 'expo-crypto';
import { read, write } from './database';
import type { CustomField, Interaction, Note, Person, PersonSummary } from '../domain/models';
import { dayBounds, weekStart } from '../domain/dates';

const peopleSummary = `
  SELECT p.*, max(i.occurred) last, count(i.id) count FROM people p
  LEFT JOIN interactions i ON p.id=i.person_id`;

export const listPeople = (query = '', includeArchived = true, limit = -1) => read(db => db.getAllAsync<PersonSummary>(`
  ${peopleSummary}
  WHERE (? OR p.archived=0) AND instr(lower(p.name || ' ' || coalesce(p.nickname,'') || ' ' || coalesce(p.category,'')),lower(?))>0
  GROUP BY p.id ORDER BY p.name COLLATE NOCASE,p.id LIMIT ?`, +includeArchived, query.trim(), limit));

export const relationshipCategories = () => read(db => db.getAllAsync<{ name: string }>('SELECT name FROM relationship_categories ORDER BY name'));

export const getPerson = (id: string) => read(async db => {
  const person = await db.getFirstAsync<PersonSummary>(`${peopleSummary} WHERE p.id=? GROUP BY p.id`, id);
  if (!person) return null;
  const notes = await db.getAllAsync<Note>('SELECT * FROM person_notes WHERE person_id=? ORDER BY modified DESC', id);
  const fields = await db.getAllAsync<CustomField>('SELECT label,value FROM person_custom_fields WHERE person_id=? ORDER BY rowid', id);
  return { person, notes, fields };
});

export const personHistory = (person: string, limit: number, offset: number) => read(db => db.getAllAsync<Interaction>(
  'SELECT * FROM interactions WHERE person_id=? ORDER BY occurred DESC, activity_id, id LIMIT ? OFFSET ?', person, limit, offset));

export type PersonInput = Omit<Person, 'id' | 'created' | 'modified'>;
export function savePerson(input: PersonInput, fields: CustomField[], id?: string) {
  const name = input.name.trim();
  if (!name) throw new Error('Enter a display name.');
  if (input.rank !== null && (!Number.isInteger(input.rank) || input.rank < 1 || input.rank > 10)) throw new Error('Rank must be between 1 and 10.');
  if (new Set(fields.map(field => field.label)).size !== fields.length) throw new Error('Give each custom field a unique label.');
  const key = id ?? randomUUID();
  const now = Date.now();
  const values = [name,input.nickname,input.photo,input.category,input.birthday,input.phone,input.email,
    input.details,input.interests,input.likes,input.dislikes,input.occupation,input.location,input.rank,input.favourite,input.archived];
  return write(async db => {
    if (input.category) await db.runAsync('INSERT OR IGNORE INTO relationship_categories VALUES (?)', input.category);
    if (id) {
      const result = await db.runAsync(`UPDATE people SET name=?,nickname=?,photo=?,category=?,birthday=?,phone=?,email=?,
        details=?,interests=?,likes=?,dislikes=?,occupation=?,location=?,rank=?,favourite=?,archived=?,modified=? WHERE id=?`, ...values, now, id);
      if (!result.changes) throw new Error('This profile no longer exists.');
    } else {
      await db.runAsync(`INSERT INTO people (name,nickname,photo,category,birthday,phone,email,details,interests,likes,
        dislikes,occupation,location,rank,favourite,archived,id,created,modified) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, ...values, key, now, now);
    }
    await db.runAsync('DELETE FROM person_custom_fields WHERE person_id=?', key);
    for (const { label, value } of fields) await db.runAsync('INSERT INTO person_custom_fields VALUES (?,?,?)', key, label, value);
    return key;
  });
}

export const setArchived = (id: string, archived: boolean) => write(db => db.runAsync(
  'UPDATE people SET archived=?,modified=? WHERE id=?', +archived, Date.now(), id));
export const deletePerson = (id: string) => write(db => db.runAsync('DELETE FROM people WHERE id=?', id));

export function saveNote(person: string, body: string, id?: string) {
  if (!body.trim()) throw new Error('Write something in this note.');
  const now = Date.now();
  return write(async db => {
    if (!id) return db.runAsync('INSERT INTO person_notes VALUES (?,?,?,?,?)', randomUUID(), person, body.trim(), now, now);
    const result = await db.runAsync('UPDATE person_notes SET body=?,modified=? WHERE id=? AND person_id=?', body.trim(), now, id, person);
    if (!result.changes) throw new Error('This note no longer exists.');
    return result;
  });
}

export const deleteNote = (id: string) => write(db => db.runAsync('DELETE FROM person_notes WHERE id=?', id));

export function saveInteraction(person: string, occurred: number, kind: string | null, body: string | null, id?: string) {
  if (!Number.isFinite(occurred)) throw new Error('Enter a valid interaction date.');
  const now = Date.now();
  return write(async db => {
    if (!id) return db.runAsync('INSERT INTO manual_interactions VALUES (?,?,?,?,?,?,?)', randomUUID(), person, occurred, kind, body, now, now);
    const result = await db.runAsync('UPDATE manual_interactions SET occurred=?,kind=?,body=?,modified=? WHERE id=? AND person_id=?',
      occurred,kind,body,now,id,person);
    if (!result.changes) throw new Error('This interaction no longer exists.');
    return result;
  });
}

export const deleteInteraction = (id: string) => write(db => db.runAsync('DELETE FROM manual_interactions WHERE id=?', id));

export function connectionsToday(today: string) {
  return read(db => db.getAllAsync<PersonSummary>(`${peopleSummary}
    WHERE i.occurred>=? AND i.occurred<? GROUP BY p.id ORDER BY count DESC,p.name COLLATE NOCASE`, ...dayBounds(today)));
}

export function socialStats(today: string) {
  return read(async db => {
    const people = await db.getAllAsync<PersonSummary>(`${peopleSummary} WHERE p.archived=0 GROUP BY p.id`);
    const totals = await db.getFirstAsync<{ today: number; week: number; manual: number; mentions: number }>(`
      SELECT count(DISTINCT CASE WHEN occurred>=? AND occurred<? THEN person_id END) today,
      count(DISTINCT CASE WHEN occurred>=? AND occurred<? THEN person_id END) week,
      count(CASE WHEN activity_id IS NULL THEN 1 END) manual,
      count(activity_id) mentions FROM interactions JOIN people ON people.id=person_id WHERE archived=0`,
      ...dayBounds(today), dayBounds(weekStart(today))[0], dayBounds(today)[1]);
    const monthly = await db.getAllAsync<{ month: string; count: number }>(`
      SELECT strftime('%Y-%m',occurred/1000,'unixepoch','localtime') month,count(*) count
      FROM interactions JOIN people ON people.id=person_id WHERE archived=0 AND occurred<?
      GROUP BY month ORDER BY month DESC LIMIT 12`, dayBounds(today)[1]);
    return { people, totals, monthly };
  });
}

export const getManualInteraction = (person: string, id: string) => read(db => db.getFirstAsync<Interaction>(
  'SELECT id,person_id,occurred,kind,body,NULL activity_id FROM manual_interactions WHERE person_id=? AND id=?', person, id));

export const mentionPeople = (query: string, limit: number) => read(db => db.getAllAsync<Person>(`
  SELECT * FROM people WHERE instr(lower(name), lower(?))>0 OR instr(lower(coalesce(nickname,'')), lower(?))>0
  ORDER BY archived, name COLLATE NOCASE, id LIMIT ?`, query.trim(), query.trim(), limit));
