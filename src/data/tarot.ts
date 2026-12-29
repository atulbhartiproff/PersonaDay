import { read, write } from './database';
import { arcana } from '../domain/arcana';
import { getDateKey } from '../utils/calendar';
import type { PersonSummary } from '../domain/models';

export type Reading = { day: string; card: number; interpretation: string; drawn: number };
const byDay = 'SELECT * FROM daily_tarot_readings WHERE day=?';

export const getReading = (day: string) => read(db => db.getFirstAsync<Reading>(byDay, day));
export function revealReading(day: string) {
  return write(async db => {
    if (day !== getDateKey(new Date())) throw new Error('A new day has started. Try revealing the current card.');
    const selected = arcana[Math.floor(Math.random() * arcana.length)];
    await db.runAsync('INSERT OR IGNORE INTO daily_tarot_readings VALUES (?,?,?,?)', day, selected.id, selected.interpretation, Date.now());
    const reading = await db.getFirstAsync<Reading>(byDay, day);
    if (!reading) throw new Error('The reading could not be saved.');
    return reading;
  });
}

export const readingHistory = (limit: number) => read(db => db.getAllAsync<Reading>(
  'SELECT * FROM daily_tarot_readings ORDER BY day DESC LIMIT ?', limit));

export function reconnectPeople(people: PersonSummary[], cutoff: number) {
  const active = people.filter(person => !person.archived);
  return {
    overdue: active.filter(person => person.last !== null && person.last < cutoff)
      .sort((a, b) => a.last! - b.last! || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    unrecorded: active.filter(person => person.last === null),
  };
}
