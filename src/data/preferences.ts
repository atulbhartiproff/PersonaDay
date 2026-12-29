import { read, write } from './database';

export const reminderKeys = ['journal','tarot','social','birthday'] as const;
export type ReminderKey = typeof reminderKeys[number];
export type Reminder = { enabled: boolean; time: string };
export type Reminders = Record<ReminderKey, Reminder>;
export const defaults: Reminders = {
  journal: { enabled: false, time: '20:00' }, tarot: { enabled: false, time: '09:00' },
  social: { enabled: false, time: '11:00' }, birthday: { enabled: false, time: '09:00' },
};
export function validReminder(value: unknown): value is Reminder {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Reminder>;
  return typeof item.enabled === 'boolean' && typeof item.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time);
}
export const getReminders = () => read(async db => {
  const rows = await db.getAllAsync<{ key: string; value: string }>("SELECT * FROM app_settings WHERE key LIKE 'reminder:%'");
  const result = { ...defaults };
  for (const key of reminderKeys) {
    const row = rows.find(item => item.key === `reminder:${key}`);
    if (!row) continue;
    const value: unknown = JSON.parse(row.value);
    if (validReminder(value)) result[key] = value;
  }
  return result;
});
export const saveReminders = (values: Reminders) => write(async db => {
  for (const key of reminderKeys) {
    if (!validReminder(values[key])) throw new Error('Reminder times must use HH:MM (24-hour time).');
    await db.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', `reminder:${key}`, JSON.stringify(values[key]));
  }
});

export const getAppPreference = (key: string) => read(async db =>
  (await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', key))?.value);
export const setAppPreference = (key: string, value: string) => write(db =>
  db.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', key, value));

export function saveReminder(key: ReminderKey, value: Reminder) {
  if (!validReminder(value)) throw new Error('Reminder times must use HH:MM (24-hour time).');
  return setAppPreference(`reminder:${key}`, JSON.stringify(value));
}
