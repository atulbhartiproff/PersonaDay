import { addDays, getDateKey, getDayDifference, parseDateKey } from '../utils/calendar';

export function dayBounds(day: string) {
  const start = parseDateKey(day);
  start.setHours(0, 0, 0, 0);
  return [start.getTime(), addDays(start, 1).getTime()] as const;
}

export function timeField(date: Date) {
  return [date.getHours(), date.getMinutes()].map(value => String(value).padStart(2, '0')).join(':');
}

export function validDay(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && getDateKey(parseDateKey(day)) === day;
}

export function parseDateTime(day: string, time: string) {
  if (!validDay(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Enter a valid date (YYYY-MM-DD) and time (HH:MM).');
  }
  const date = parseDateKey(day);
  const [hours, minutes] = time.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  if (timeField(date) !== time) throw new Error('That local time does not exist on this date.');
  return date.getTime();
}

export function dateLabel(day: string, today: string) {
  if (day === today) return 'Today';
  if (getDateKey(addDays(parseDateKey(today), -1)) === day) return 'Yesterday';
  return parseDateKey(day).toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
}

export function weekStart(today: string) {
  const date = parseDateKey(today);
  return getDateKey(addDays(date, -((date.getDay() + 6) % 7)));
}

export function streaks(days: string[], today: string) {
  const dates = [...new Set(days)].filter(day => day <= today).sort();
  let run = 0;
  let longest = 0;
  dates.forEach((day, index) => {
    run = index && getDayDifference(parseDateKey(dates[index - 1]), parseDateKey(day)) === 1 ? run + 1 : 1;
    longest = Math.max(run, longest);
  });
  const last = dates.at(-1);
  return { longest, current: last && getDayDifference(parseDateKey(last), parseDateKey(today)) <= 1 ? run : 0 };
}
