import { useCallback, useState, type ComponentProps, type ReactNode } from 'react';
import { Alert, AppState, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Constants from 'expo-constants';
import { Backdrop, Body, Busy, Button, Field, Glyph, Heading, Meta, Row, Screen, ScreenTitle, Sheet, State, confirm, showError, useUnsaved } from '../components/diary/kit';
import { DateTimeField } from '../components/diary/DateTimeField';
import { activitySort } from '../data/activities';
import { getAppPreference, getReminders, reminderKeys, saveReminder, setAppPreference, validReminder, type Reminder, type ReminderKey } from '../data/preferences';
import { listAttachments, listNames, removeAttachment, removeName, resetPreferences, saveName, type Vocabulary } from '../data/management';
import { appearanceKey, defaultAppearance, presets, validBackground, type Appearance } from '../domain/appearance';
import { tiers } from '../domain/freshness';
import { colour, radius, space } from '../domain/theme';
import { getDateKey } from "../utils/calendar";
import { eraseDiary, exportBackup, pickBackup, restoreBackup } from '../services/backup';
import { collectMedia, mediaUsage, pickImages, releaseMedia } from '../services/media';
import { reconcileReminders, reminderPermissionStatus, requestReminderPermission } from '../services/reminders';
import { useQuery } from '../hooks/useDiary';
import { useAppearance } from '../hooks/useAppearance';

const sections = {
  appearance: 'Appearance', notifications: 'Notifications', activity: 'Activity', social: 'Social Links',
  tarots: 'Tarots', storage: 'Data and Storage', about: 'About', danger: 'Danger Zone',
  categories: 'Journal categories', tags: 'Journal tags', relationships: 'Relationship categories', attachments: 'Journal attachments',
} as const;
type Section = keyof typeof sections;
type Icon = ComponentProps<typeof Glyph>['name'];

function open(section: Section) {
  router.push({ pathname: '/settings/[section]', params: { section } });
}
function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}
function Option({ label, value, icon, onPress, danger }: { label: string; value?: string; icon: Icon; onPress: () => void; danger?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.option, pressed && { backgroundColor: colour.elevated }]}>
    <Glyph name={icon} tint={danger ? colour.danger : colour.gold} />
    <Text style={[styles.label, danger && { color: colour.danger }]}>{label}</Text>
    {!!value && <Meta>{value}</Meta>}
    <Glyph name="chevron-forward" tint={colour.mutedText} size={14} />
  </Pressable>;
}
function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <View style={styles.option}>
    <Text style={styles.label}>{label}</Text>
    <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label}
      trackColor={{ false: colour.elevated, true: colour.shadowGold }} ios_backgroundColor={colour.elevated}
      thumbColor={value ? colour.highlight : undefined} />
  </View>;
}
function useOperation() {
  const [busy, setBusy] = useState('');
  useUnsaved(false, undefined, !!busy);
  async function run(message: string, task: () => Promise<void>) {
    if (busy) return;
    setBusy(message);
    try { await task(); } catch (error) { showError(error); } finally { setBusy(''); }
  }
  return { busy, run, report: setBusy, status: busy ? <Busy label={busy} /> : null };
}

export default function SettingsScreen() {
  const appearance = useAppearance();
  const preset = Object.entries(presets).find(([, value]) => value.toLowerCase() === appearance.background.toLowerCase())?.[0];
  return <Screen><ScreenTitle title="Settings" />
    <Group>
      <Option icon="color-palette-outline" label="Appearance" value={appearance.wallpaper ? 'Wallpaper' : preset ?? 'Custom'} onPress={() => open('appearance')} />
      <Option icon="notifications-outline" label="Notifications" onPress={() => open('notifications')} />
      <Option icon="journal-outline" label="Activity" onPress={() => open('activity')} />
      <Option icon="people-outline" label="Social Links" onPress={() => open('social')} />
      <Option icon="sparkles-outline" label="Tarots" onPress={() => open('tarots')} />
    </Group>
    <Group>
      <Option icon="server-outline" label="Data and Storage" onPress={() => open('storage')} />
      <Option icon="information-circle-outline" label="About" onPress={() => open('about')} />
    </Group>
    <Group><Option icon="warning-outline" label="Danger Zone" danger onPress={() => open('danger')} /></Group>
  </Screen>;
}

function AppearanceSettings() {
  const values = useAppearance();
  const [custom, setCustom] = useState('');
  const { busy, run, status } = useOperation();
  const save = (next: Appearance) => setAppPreference(appearanceKey, JSON.stringify(next)).then(() => collectMedia());
  const change = (next: Partial<Appearance>) => void run('Updating appearance…', () => save({ ...values, ...next }));

  function choose() {
    void run('Importing wallpaper…', async () => {
      const [file] = await pickImages('library', false);
      if (!file) return;
      try { await save({ ...values, wallpaper: file }); }
      finally {
        releaseMedia(file);
        await collectMedia();
      }
    });
  }
  return <>
    {status}
    <View style={[styles.preview, { backgroundColor: values.background }]}>
      <Backdrop /><Glyph name="moon-outline" size={24} /><Heading>PersonaDay</Heading>
    </View>
    <Heading>Background</Heading>
    <View style={styles.swatches}>{Object.entries(presets).map(([name, value]) => <Pressable key={name}
      accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: values.background === value && !values.wallpaper }}
      disabled={!!busy} onPress={() => change({ background: value, wallpaper: null })}
      style={[styles.swatch, { backgroundColor: value }, values.background === value && !values.wallpaper && styles.current]}>
      <Text style={styles.swatchText}>{name}</Text>
    </Pressable>)}</View>
    <Field label="Custom dark colour" placeholder={values.background} value={custom} onChangeText={setCustom} autoCapitalize="characters" autoCorrect={false} />
    <Button label="Apply colour" icon="color-filter-outline" disabled={!!busy || !validBackground(custom)} onPress={() => change({ background: custom, wallpaper: null })} />
    {!!custom && !validBackground(custom) && <Meta>Use a dark six-digit hex colour, such as #181522, to keep text readable.</Meta>}
    <Group>
      <Option icon="image-outline" label={values.wallpaper ? 'Replace wallpaper' : 'Choose wallpaper'} onPress={choose} />
      {values.wallpaper && <View style={styles.option}><Text style={styles.label}>Wallpaper dimming</Text>
        <Button label="Less dimming" icon="remove" iconOnly disabled={!!busy || values.dim <= 0.75}
          onPress={() => change({ dim: Math.max(0.75, Math.round((values.dim - 0.05) * 100) / 100) })} />
        <Meta>{Math.round(values.dim * 100)}%</Meta>
        <Button label="More dimming" icon="add" iconOnly disabled={!!busy || values.dim >= 0.95}
          onPress={() => change({ dim: Math.min(0.95, Math.round((values.dim + 0.05) * 100) / 100) })} />
      </View>}
      {values.wallpaper && <Option icon="close-circle-outline" label="Remove wallpaper" onPress={() => change({ wallpaper: null })} />}
    </Group>
    <Group>
      <Toggle label="Celestial decoration" value={values.stars} disabled={!!busy} onChange={stars => change({ stars })} />
      <Toggle label="Reduce motion in the diary" value={values.reduced} disabled={!!busy} onChange={reduced => change({ reduced })} />
      <Option icon="refresh-outline" label="Reset appearance" onPress={() => change(defaultAppearance)} />
    </Group>
  </>;
}

const reminderLabels: Record<ReminderKey, string> = { journal: 'Journaling', tarot: 'Daily tarot', social: 'Weekly Social Link check-in', birthday: 'Birthdays' };

function NotificationSettings() {
  const query = useQuery(getReminders);
  const values = query.data ?? query.previous;
  const [status, setStatus] = useState('Checking…');
  const [editing, setEditing] = useState<ReminderKey>();
  const [time, setTime] = useState('');
  const operation = useOperation();
  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = () => void reminderPermissionStatus().then(value => {
      if (active) setStatus(value);
    }).catch(() => { if (active) setStatus('Unavailable'); });
    refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { active = false; subscription.remove(); };
  }, []));
  function update(key: ReminderKey, next: Reminder) {
    if (!values) return;
    const previous = values[key];
    void operation.run('Updating reminders…', async () => {
      if (next.enabled && !previous.enabled) {
        const allowed = await requestReminderPermission();
        setStatus(await reminderPermissionStatus());
        if (!allowed) throw new Error('Allow Expo Go notifications in device settings to enable reminders.');
      }
      await saveReminder(key, next);
      try { await reconcileReminders(); }
      catch {
        await saveReminder(key, previous);
        await reconcileReminders().catch(() => undefined);
        throw new Error('The system could not update the reminder. The previous setting was restored.');
      }
    });
  }
  const [currentDay] = useState(() => getDateKey(new Date()));
  return <>
    {operation.status}<State {...query} loading={query.loading && !values} />
    <Group><Option icon="checkmark-circle-outline" label="Notification permission" value={status} onPress={() => void Linking.openSettings().catch(showError)} /></Group>
    {values && <Group>{reminderKeys.map(key => <View key={key}>
      <Toggle label={reminderLabels[key]} value={values[key].enabled} disabled={!!operation.busy} onChange={enabled => update(key, { ...values[key], enabled })} />
      {values[key].enabled && <Option icon="time-outline" label="Reminder time" value={values[key].time} onPress={() => {
        setTime(values[key].time); setEditing(key);
      }} />}
    </View>)}</Group>}
    <Meta>Delivery follows device settings. Upcoming birthdays are refreshed when you open PersonaDay.</Meta>
    {editing && <Sheet title={reminderLabels[editing]} close={() => setEditing(undefined)}>
      <DateTimeField part="time" day={currentDay} time={time} onChange={(_, value) => setTime(value)} />
      <Button label="Done" primary disabled={!validReminder({ enabled: true, time })} onPress={() => {
        update(editing, { enabled: true, time }); setEditing(undefined);
      }} />
    </Sheet>}
  </>;
}

const getSort = () => getAppPreference('activity:sort');
const getReveal = () => getAppPreference('tarot:animate');

function JournalSettings() {
  const sort = useQuery(getSort);
  const value = sort.data ?? sort.previous ?? 'Newest';
  const [openSort, setOpenSort] = useState(false);
  return <><Group>
    <Option icon="folder-outline" label="Journal categories" onPress={() => open('categories')} />
    <Option icon="pricetags-outline" label="Journal tags" onPress={() => open('tags')} />
    <Option icon="swap-vertical-outline" label="Default sorting" value={value} onPress={() => setOpenSort(true)} />
  </Group>{openSort && <Sheet title="Default sorting" close={() => setOpenSort(false)}>
    <Row>{Object.keys(activitySort).map(key => <Button key={key} label={key} selected={value === key} onPress={() =>
      void setAppPreference('activity:sort', key).then(() => setOpenSort(false)).catch(showError)} />)}</Row>
  </Sheet>}</>;
}

function SocialSettings() {
  return <><Group>
    <Option icon="folder-outline" label="Relationship categories" onPress={() => open('relationships')} />
    <Option icon="archive-outline" label="Archived people" onPress={() => router.navigate({ pathname: '/(tabs)/social-link', params: { view: 'archived' } })} />
  </Group><Heading>Freshness legend</Heading><Group>
    {tiers.map((tier, index) => <View key={tier.label} style={styles.option}>
      <View style={[styles.dot, { backgroundColor: tier.colour }]} /><Text style={styles.label}>{tier.label}</Text>
      <Meta>{index === 6 ? '42+ days' : `${tier.min}–${tiers[index + 1].min - 1} days`}</Meta>
    </View>)}
  </Group></>;
}

function TarotSettings() {
  const settings = useQuery(getReveal);
  return <Group>
    <Toggle label="Animate daily reveal" value={(settings.data ?? settings.previous) !== 'false'}
      onChange={enabled => void setAppPreference('tarot:animate', String(enabled)).catch(showError)} />
    <Option icon="book-outline" label="Reading history" onPress={() => router.push('/reading-history')} />
  </Group>;
}

function VocabularySettings({ table }: { table: Vocabulary }) {
  const query = useQuery(useCallback(() => listNames(table), [table]));
  const [editing, setEditing] = useState<string>();
  const [text, setText] = useState('');
  const { busy, run, status } = useOperation();
  return <>
    {status}<Button label="Add label" icon="add" onPress={() => { setText(''); setEditing(''); }} />
    <State {...query} empty={query.data?.length === 0 ? 'No labels yet.' : undefined} />
    {!!query.data?.length && <Group>{query.data.map(({ name }) => <View key={name} style={styles.option}>
      <Text style={styles.label}>{name}</Text>
      <Button label={`Rename ${name}`} icon="create-outline" iconOnly disabled={!!busy} onPress={() => { setText(name); setEditing(name); }} />
      <Button label={`Remove ${name}`} icon="trash-outline" iconOnly danger disabled={!!busy} onPress={() =>
        confirm(`Remove ${name}?`, 'This label will be removed from the records that use it.', () =>
          void run('Removing label…', () => removeName(table, name)), 'Remove')} />
    </View>)}</Group>}
    {editing !== undefined && <Sheet title={editing ? 'Rename label' : 'Add label'} close={() => setEditing(undefined)}>
      <Field label="Name" value={text} onChangeText={setText} />
      <Button label="Save" primary disabled={!!busy || !text.trim()} onPress={() => void run('Saving label…', async () => {
        await saveName(table, text, editing || undefined); setEditing(undefined);
      })} />
    </Sheet>}
  </>;
}

function StorageSettings() {
  const storage = useQuery(mediaUsage);
  const { busy, run, report, status } = useOperation();
  async function choose() {
    const file = await pickBackup();
    if (!file) return;
    Alert.alert('Replace this diary?', 'Import replaces journal entries, Social Links, readings, preferences, and media.', [
      { text: 'Cancel', style: 'cancel', onPress: () => { if (file.exists) file.delete(); } },
      { text: 'Replace diary', style: 'destructive', onPress: () => void run('Restoring backup…', async () => {
        try {
          const cleaned = await restoreBackup(file, report);
          await reconcileReminders();
          Alert.alert('Backup restored', cleaned ? undefined : 'Some previous files could not be cleaned up.');
        } finally { if (file.exists) file.delete(); }
      }) },
    ], { cancelable: false });
  }
  return <>{status}<State {...storage} />
    {storage.data && <Meta>{(storage.data.bytes / (1024 * 1024)).toFixed(1)} MB · {storage.data.count} files
      {storage.data.missing ? ` · ${storage.data.missing} unavailable` : ''}</Meta>}
    <Group>
      <Option icon="attach-outline" label="Journal attachments" onPress={() => { if (!busy) open('attachments'); }} />
      <Option icon="share-outline" label="Export backup" onPress={() => void run('Exporting backup…', () => exportBackup(report))} />
      <Option icon="download-outline" label="Import backup" onPress={() => void run('Opening Files…', choose)} />
    </Group>
    <Meta>Backups are unencrypted and may include private notes, photos, and recordings.</Meta>
  </>;
}
function AttachmentSettings() {
  const [limit, setLimit] = useState(25);
  const { busy, run, status } = useOperation();
  const items = useQuery(useCallback(() => listAttachments(limit), [limit]));
  return <>{status}<State {...items} empty={items.data?.length === 0 ? 'No journal attachments.' : undefined} />
    {!!items.data?.length && <Group>{items.data.map(item => <View key={item.id} style={styles.option}>
      <Glyph name={item.kind === 'image' ? 'image-outline' : 'mic-outline'} />
      <View style={{ flex: 1 }}><Text style={styles.label}>{item.title || 'Journal entry'}</Text><Meta>{item.kind === 'image' ? 'Photo' : 'Voice note'}</Meta></View>
      <Button label="Open entry" icon="open-outline" iconOnly disabled={!!busy} onPress={() => router.push({ pathname: '/entry', params: { id: item.activity_id } })} />
      <Button label="Remove attachment" icon="trash-outline" iconOnly danger disabled={!!busy}
        onPress={() => confirm('Remove this attachment?', 'The attachment will be removed from the journal entry.', () =>
          void run('Removing attachment…', async () => { await removeAttachment(item.id); await collectMedia(); }), 'Remove')} />
    </View>)}</Group>}
    {items.data?.length === limit && <Button label="Load more" onPress={() => setLimit(limit + 25)} />}
  </>;
}

function DangerSettings() {
  const { run, status } = useOperation();
  return <>{status}<Group>
    <Option icon="refresh-outline" label="Reset preferences" danger onPress={() => confirm('Reset preferences?', 'Appearance, reminder, and reading settings return to their defaults. Journal records and reading history are kept.', () =>
      void run('Resetting preferences…', async () => { await resetPreferences(); await collectMedia(); await reconcileReminders(); }), 'Reset')} />
    <Option icon="trash-outline" label="Delete all diary data" danger onPress={() => confirm('Delete all diary data?', 'This permanently removes entries, Social Links, readings, preferences, and media from this device.', () =>
      void run('Deleting diary data…', async () => {
        const cleaned = await eraseDiary(); await reconcileReminders();
        Alert.alert('Diary records deleted', cleaned ? undefined : 'Some files or drafts could not be cleaned up.');
      }), 'Delete all data')} />
  </Group></>;
}
function AboutSettings() {
  return <><Heading>PersonaDay {Constants.expoConfig?.version ?? '1.0.0'}</Heading>
    <Meta>Your journal is stored locally on this device.</Meta>
    <Heading>Typography</Heading>
    <Body>UnifrakturMaguntia, Cinzel Decorative, Cinzel, and Cormorant Garamond are distributed under the SIL Open Font License 1.1.</Body>
    <Heading>Artwork</Heading>
    <Body>Original Major Arcana illustrations and celestial ornaments created for PersonaDay. Interface icons by Ionicons.</Body>
    <Meta>Tarot is for entertainment and personal reflection.</Meta>
  </>;
}

export function SettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: Section }>();
  const content = {
    appearance: <AppearanceSettings />, notifications: <NotificationSettings />, activity: <JournalSettings />,
    social: <SocialSettings />, tarots: <TarotSettings />, storage: <StorageSettings />, about: <AboutSettings />,
    danger: <DangerSettings />, categories: <VocabularySettings table="categories" />, tags: <VocabularySettings table="tags" />,
    relationships: <VocabularySettings table="relationship_categories" />, attachments: <AttachmentSettings />,
  };
  return <Screen><ScreenTitle title={sections[section] ?? 'Settings'} />{content[section]}</Screen>;
}

const styles = StyleSheet.create({
  group: { backgroundColor: colour.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colour.shadowGold, borderRadius: radius.control, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: space.md, paddingVertical: space.xs,
    gap: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colour.border },
  label: { flex: 1, color: colour.text, fontSize: 15 },
  preview: { height: 126, borderRadius: radius.card, borderColor: colour.shadowGold, borderWidth: 1, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', gap: space.sm },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: '30%', minHeight: 52, flexGrow: 1, justifyContent: 'center', alignItems: 'center', borderRadius: radius.control,
    borderWidth: 1, borderColor: colour.border, padding: space.xs },
  swatchText: { color: colour.text, fontSize: 12, textAlign: 'center' },
  current: { borderColor: colour.highlight },
  dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 1, borderColor: colour.mutedText },
});
