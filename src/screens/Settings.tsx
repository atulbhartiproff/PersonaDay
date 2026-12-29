import { useState } from 'react';
import { Alert } from 'react-native';
import Constants from 'expo-constants';
import { Body, Busy, Button, Card, Field, Heading, Row, Screen, ScreenTitle, State, confirm, showError, useUnsaved } from '../components/diary/kit';
import { getReminders, reminderKeys, saveReminders, validReminder, type ReminderKey, type Reminders } from '../data/preferences';
import { tiers } from '../domain/freshness';
import { eraseDiary, exportBackup, pickBackup, restoreBackup } from '../services/backup';
import { mediaUsage } from '../services/media';
import { reconcileReminders, requestReminderPermission } from '../services/reminders';
import { useQuery } from '../hooks/useDiary';

const labels: Record<ReminderKey, string> = {
  journal: 'Journaling', tarot: 'Daily tarot', social: 'Weekly Social Link check-in', birthday: 'Birthdays',
};

export default function SettingsScreen() {
  const stored = useQuery(getReminders);
  const storage = useQuery(mediaUsage);
  const [draft, setDraft] = useState<Reminders>();
  const [busy, setBusy] = useState('');
  const values = draft ?? stored.data;
  const invalid = values && reminderKeys.some(key => !validReminder(values[key]));
  useUnsaved(!!draft, undefined, !!busy);

  async function run(initial: string, operation: () => Promise<void>) {
    setBusy(initial);
    try { await operation(); }
    catch (error) { showError(error); }
    finally { setBusy(''); }
  }

  async function save() {
    if (!values || invalid) return;
    await run('Saving reminders…', async () => {
      if (reminderKeys.some(key => values[key].enabled) && !await requestReminderPermission()) {
        throw new Error('Notifications are disabled. Allow notifications for Expo Go in your device Settings, then try again.');
      }
      await saveReminders(values);
      setDraft(undefined);
      await reconcileReminders();
    });
  }

  async function chooseBackup() {
    setBusy('Opening the document picker…');
    try {
      const file = await pickBackup();
      if (!file) return;
      Alert.alert('Replace this diary?', 'Restoring will replace your journal, Social Links, readings, reminders, and media. Export a copy first if you want to keep the current data.', [
        { text: 'Cancel', style: 'cancel', onPress: () => { if (file.exists) file.delete(); } },
        { text: 'Replace diary', style: 'destructive', onPress: () => void run('Validating backup…', async () => {
          try {
            const cleaned = await restoreBackup(file, setBusy);
            setDraft(undefined);
            Alert.alert('Backup restored', cleaned ? 'Your diary data and media are ready to use.'
              : 'Your diary was restored. Some previous files or draft data could not be cleaned up.');
            await reconcileReminders();
          } finally { if (file.exists) file.delete(); }
        }) },
      ], { cancelable: false });
    } catch (error) { showError(error); }
    finally { setBusy(''); }
  }

  return <Screen>
    <ScreenTitle title="Settings" />
    {!!busy && <Busy label={busy} />}
    <Card><Heading>Local reminders</Heading>
      <Body muted>Delivery follows your device’s notification settings. Birthday reminders are scheduled for the next 30 days and refreshed when you open PersonaDay.</Body>
      <State {...stored} />
      {values && reminderKeys.map(key => <Card key={key}>
        <Body>{labels[key]}</Body>
        <Row><Button label={values[key].enabled ? 'Enabled' : 'Disabled'} selected={values[key].enabled}
          disabled={!!busy} onPress={() => setDraft({ ...values, [key]: { ...values[key], enabled: !values[key].enabled } })} /></Row>
        {values[key].enabled && <Field label={`${labels[key]} time (HH:MM)`} value={values[key].time}
          editable={!busy} onChangeText={time => setDraft({ ...values, [key]: { ...values[key], time } })} />}
      </Card>)}
      {invalid && <Body>Enter a time in 24-hour HH:MM format.</Body>}
      <Row><Button label="Save reminder settings" selected disabled={!draft || !!busy || !!invalid} onPress={() => void save()} />
        {draft && <Button label="Reset changes" disabled={!!busy} onPress={() => setDraft(undefined)} />}</Row>
    </Card>
    <Card><Heading>Backup and storage</Heading>
      <Body muted>Backups contain private notes, profile information, and media in an unencrypted file.</Body>
      <State {...storage} />
      {storage.data && <Body>{(storage.data.bytes / (1024 * 1024)).toFixed(1)} MB of media · {storage.data.count} files
        {storage.data.missing ? ` · ${storage.data.missing} unavailable` : ''}</Body>}
      <Row>
        <Button label="Export backup" disabled={!!busy} onPress={() => void run('Preparing backup…', () => exportBackup(setBusy))} />
        <Button label="Import backup" disabled={!!busy} onPress={() => void chooseBackup()} />
      </Row>
    </Card>
    <Card><Heading>Freshness legend</Heading>
      {tiers.map((tier, index) => <Row key={tier.label}><Card outline={tier.colour}><Body>{tier.label} · {index === 6 ? '42+ days' : `${tier.min}–${tiers[index + 1].min - 1} days`}</Body></Card></Row>)}
      <Body muted>Freshness reflects the time since an interaction was recorded.</Body>
    </Card>
    <Card><Heading>Application</Heading><Body>PersonaDay {Constants.expoConfig?.version ?? '1.0.0'}</Body>
      <Body muted>Your diary is stored locally on this device.</Body>
      <Button label="Delete all diary data" danger disabled={!!busy} onPress={() => confirm('Delete all diary data?', 'This permanently removes journal entries, Social Links, readings, reminders, drafts, and media from this device.', () => {
        void run('Deleting diary data…', async () => {
          const cleaned = await eraseDiary();
          setDraft(undefined);
          Alert.alert('Diary records deleted', cleaned ? undefined : 'Some files or draft data could not be cleaned up.');
          await reconcileReminders();
        });
      }, 'Delete all data')} />
    </Card>
  </Screen>;
}
