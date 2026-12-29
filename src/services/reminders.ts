import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getReminders, type Reminder } from '../data/preferences';
import { listPeople } from '../data/people';
import { addDays, getDateKey, parseDateKey } from '../utils/calendar';
import { freshness } from '../domain/freshness';

const prefix = 'personaday:';
const channelId = 'diary-reminders';
const triggerType = Notifications.SchedulableTriggerInputTypes;
type Schedule = { key: string; title: string; body: string; trigger: Notifications.SchedulableNotificationTriggerInput };

if (Platform.OS === 'ios' || Platform.OS === 'android') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}
function granted(permissions: Notifications.NotificationPermissionsStatus) {
  return permissions.granted || permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}
async function setupChannel() {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(channelId, {
    name: 'Diary reminders', importance: AndroidImportance.DEFAULT,
  });
}
export async function requestReminderPermission() {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') throw new Error('Local reminders are available on iOS and Android.');
  await setupChannel();
  const permissions = await Notifications.getPermissionsAsync();
  if (granted(permissions)) return true;
  return permissions.canAskAgain && granted(await Notifications.requestPermissionsAsync());
}

function time(reminder: Reminder) {
  const [hour, minute] = reminder.time.split(':').map(Number);
  return { hour, minute, channelId };
}
function atTime(date: Date, reminder: Reminder) {
  const { hour, minute } = time(reminder);
  const result = new Date(date);
  result.setHours(hour, minute, 0, 0);
  return result;
}
async function refresh() {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const settings = await getReminders();
  const permission = await Notifications.getPermissionsAsync();
  const schedules: Schedule[] = [];
  if (granted(permission)) {
    await setupChannel();
    const now = new Date();
    const today = getDateKey(now);
    if (settings.journal.enabled) schedules.push({ key: 'journal', title: 'PersonaDay', body: 'Take a moment to write about your day.',
      trigger: { type: triggerType.DAILY, ...time(settings.journal) } });
    if (settings.tarot.enabled) schedules.push({ key: 'tarot', title: 'PersonaDay', body: 'Your daily Arcana is ready to reveal.',
      trigger: { type: triggerType.DAILY, ...time(settings.tarot) } });
    if (settings.social.enabled || settings.birthday.enabled) {
      const people = await listPeople('', false);
      if (settings.social.enabled && people.some(person => (freshness(person.last, today).days ?? -1) >= 28)) {
        schedules.push({ key: 'social', title: 'PersonaDay', body: 'Would you like to check in with a Social Link?',
          trigger: { type: triggerType.WEEKLY, weekday: 1, ...time(settings.social) } });
      }
      if (settings.birthday.enabled) {
        for (let offset = 0; offset < 30; offset++) {
          const date = atTime(addDays(parseDateKey(today), offset), settings.birthday);
          const day = getDateKey(date);
          if (date <= now || !people.some(person => person.birthday?.slice(5) === day.slice(5))) continue;
          schedules.push({ key: `birthday:${day}`, title: 'PersonaDay', body: 'A Social Link has a birthday today.',
            trigger: { type: triggerType.DATE, date, channelId } });
        }
      }
    }
  }
  const existing = (await Notifications.getAllScheduledNotificationsAsync()).filter(item => item.identifier.startsWith(prefix));
  const desired = new Map(schedules.map(item => {
    const stamp = JSON.stringify(item.trigger);
    return [prefix + item.key, { item, stamp }];
  }));
  for (const current of existing) {
    const match = desired.get(current.identifier);
    if (match && current.content.data?.stamp === match.stamp) desired.delete(current.identifier);
    else await Notifications.cancelScheduledNotificationAsync(current.identifier);
  }
  for (const [identifier, { item, stamp }] of desired) {
    await Notifications.scheduleNotificationAsync({ identifier,
      content: { title: item.title, body: item.body, data: { stamp } }, trigger: item.trigger });
  }
}
let scheduled = Promise.resolve();
export function reconcileReminders() {
  const next = scheduled.then(refresh);
  scheduled = next.catch(() => undefined);
  return next;
}

export async function reminderPermissionStatus() {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return 'Unavailable';
  const permission = await Notifications.getPermissionsAsync();
  return granted(permission) ? 'Allowed' : permission.canAskAgain ? 'Not requested' : 'Blocked in device settings';
}
