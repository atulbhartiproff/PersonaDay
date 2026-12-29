import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { getActivity, saveActivity, deleteActivity, activityOptions } from '../data/activities';
import { mentionPeople } from '../data/people';
import { Body, Button, Card, Field, Heading, Row, Screen, ScreenTitle, State, Avatar, confirm, showError, styles, useUnsaved } from '../components/diary/kit';
import { DateTimeField } from '../components/diary/DateTimeField';
import { Photo, Recorder, Recording } from '../components/diary/Media';
import { collectMedia, pickImages, releaseMedia } from '../services/media';
import { useQuery } from '../hooks/useDiary';
import { getDateKey } from '../utils/calendar';
import { parseDateTime, timeField, validDay } from '../domain/dates';
import type { ActivityDetail, Attachment, Mention, Person } from '../domain/models';
import { updateMentions } from '../domain/mentions';
import { colour } from '../domain/theme';

const draftKey = '@persona/activity-draft-v1';
const moods = ['Joyful', 'Calm', 'Grateful', 'Reflective', 'Awed', 'Restless', 'Sad', 'Frustrated', 'Tired'];

type TextDraft = {
  title: string; body: string; day: string; time: string; mood: string; category: string;
  tags: string; favourite: boolean; pinned: boolean; mentions: Mention[];
};

function draftFor(entry: ActivityDetail | null, day?: string): TextDraft {
  const date = new Date(entry?.occurred ?? Date.now());
  return {
    title: entry?.title ?? '', body: entry?.body ?? '', day: entry ? getDateKey(date) : day ?? getDateKey(date),
    time: timeField(date), mood: entry?.mood ?? '', category: entry?.category ?? '', tags: entry?.tags.join(', ') ?? '',
    favourite: !!entry?.favourite, pinned: !!entry?.pinned, mentions: entry?.mentions ?? [],
  };
}

function Composer({ entry, initial, recovered }: { entry: ActivityDetail | null; initial: TextDraft; recovered: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [attachments, setAttachments] = useState(entry?.attachments ?? []);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [controlledSelection, setControlledSelection] = useState<typeof selection>();
  const [dirty, setDirty] = useState(recovered);
  const [preview, setPreview] = useState(false);
  const [finished, setFinished] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const owned = useRef(new Set<string>());
  const draftWrites = useRef(Promise.resolve());
  const options = useQuery(activityOptions);
  const mentionQuery = draft.body.slice(0, selection.start).match(/(?:^|\s)@([^@\n]{0,40})$/);
  const mentionStart = mentionQuery ? selection.start - mentionQuery[0].trimStart().length : -1;
  const freeMention = !!mentionQuery && selection.start === selection.end &&
    !draft.mentions.some(item => mentionStart >= item.start && mentionStart < item.start + item.label.length);
  const search = freeMention ? mentionQuery?.[1] ?? '' : '';
  const people = useQuery(useCallback(() => freeMention ? mentionPeople(search, 7) : Promise.resolve([]), [freeMention, search]));
  const clearDraft = useCallback(() => {
    if (entry) return;
    draftWrites.current = draftWrites.current.catch(() => undefined).then(() => AsyncStorage.removeItem(draftKey)).catch(showError);
  }, [entry]);

  useEffect(() => {
    const files = owned.current;
    return () => {
      files.forEach(releaseMedia);
      if (files.size) void collectMedia().catch(showError);
    };
  }, []);
  useEffect(() => {
    if (dirty && !entry && !finished) {
      draftWrites.current = draftWrites.current.catch(() => undefined).then(() =>
        AsyncStorage.setItem(draftKey, JSON.stringify(draft))).catch(showError);
    }
  }, [draft, dirty, entry, finished]);
  useEffect(() => {
    if (finished) {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/activity');
    }
  }, [finished]);
  useUnsaved(!finished && dirty, clearDraft, !finished && (busy || recording));

  function change(values: Partial<TextDraft>) {
    setDraft(previous => ({ ...previous, ...values }));
    setDirty(true);
  }
  const addAttachment = useCallback((attachment: Attachment) => {
    owned.current.add(attachment.file);
    setAttachments(items => [...items, attachment]);
    setDirty(true);
  }, []);
  function editBody(body: string, replaced = selection) {
    change({ body, mentions: updateMentions(draft.body, body, draft.mentions, replaced) });
  }
  function insertMention(person: Person) {
    const text = '@' + person.name;
    const body = draft.body.slice(0, mentionStart) + text + ' ' + draft.body.slice(selection.end);
    const next = mentionStart + text.length + 1;
    change({ body, mentions: [...updateMentions(draft.body, body, draft.mentions),
      { start: mentionStart, person_id: person.id, label: text }] });
    setSelection({ start: next, end: next });
    setControlledSelection({ start: next, end: next });
  }
  function format(marker: string) {
    const { start, end } = selection;
    const body = draft.body.slice(0, start) + marker + draft.body.slice(start, end) + marker + draft.body.slice(end);
    // Wrapping keeps any fully selected mention ranges linked.
    const mentions = draft.mentions.flatMap(item => {
      const last = item.start + item.label.length;
      if ((start > item.start && start < last) || (end > item.start && end < last)) return [];
      const shift = (item.start >= start ? marker.length : 0) + (item.start >= end ? marker.length : 0);
      return [{ ...item, start: item.start + shift }];
    });
    change({ body, mentions });
    const cursor = { start: start + marker.length, end: end + marker.length };
    setSelection(cursor);
    setControlledSelection(cursor);
  }
  async function images(source: 'library' | 'camera') {
    setBusy(true);
    try {
      for (const file of await pickImages(source, true)) addAttachment({ id: randomUUID(), kind: 'image', file, duration: null });
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }
  async function save() {
    if (busy || recording) return;
    setBusy(true);
    try {
      const id = await saveActivity({ title: draft.title.trim() || null, body: draft.body,
        occurred: entry && draft.day === initial.day && draft.time === initial.time ? entry.occurred : parseDateTime(draft.day, draft.time), mood: draft.mood || null, category: draft.category.trim() || null,
        tags: draft.tags.split(',').map(tag => tag.trim()).filter(Boolean), pinned: +draft.pinned, favourite: +draft.favourite,
        attachments, mentions: draft.mentions }, entry?.id);
      clearDraft();
      if (id) setFinished(true);
      void collectMedia().catch(showError);
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }

  return <Screen>
    <ScreenTitle title={entry ? 'Edit entry' : 'New entry'} />
    {recovered && <Body muted>Recovered your text draft. Add any unsaved media again.</Body>}
    <View pointerEvents={busy ? 'none' : 'auto'} style={{ gap: 12 }}>
      <Field label="Title" value={draft.title} onChangeText={title => change({ title })} placeholder="Optional" />
      <Row><Button label="Bold" onPress={() => format('**')} /><Button label="Italic" onPress={() => format('_')} />
        <Button label="@ Mention" onPress={() => {
          const before = draft.body.slice(0, selection.start);
          const token = before && !/\s$/.test(before) ? ' @' : '@';
          const next = selection.start + token.length;
          editBody(before + token + draft.body.slice(selection.end));
          setSelection({ start: next, end: next });
          setControlledSelection({ start: next, end: next });
        }} /></Row>
      <Field label="Journal text" multiline value={draft.body} onChangeText={body => editBody(body)} selection={controlledSelection}
        onSelectionChange={event => { setSelection(event.nativeEvent.selection); setControlledSelection(undefined); }}
        placeholder="What happened today?" />
      {freeMention && <><State {...people} empty={people.data?.length === 0 ? 'No matching Social Links.' : undefined} />
        {people.data?.map(person => <Pressable key={person.id} accessibilityRole="button" style={styles.row} onPress={() => insertMention(person)}>
          <Avatar name={person.name} photo={person.photo} />
          <View><Body>{person.name}</Body><Body muted>{[person.nickname, person.category, person.location, person.archived ? 'Archived' : null,
            people.data?.filter(item => item.name.toLowerCase() === person.name.toLowerCase()).length !== 1
              ? `Profile ${person.id.slice(0, 6)}` : null].filter(Boolean).join(' · ')}</Body></View>
        </Pressable>)}</>}
      {!!draft.mentions.length && <Row>{draft.mentions.map(item => <Button key={item.start} selected label={`${item.label} ×`}
        onPress={() => {
          const end = item.start + item.label.length;
          editBody(draft.body.slice(0, item.start) + draft.body.slice(end), { start: item.start, end });
        }} />)}</Row>}
      {!!draft.body && <Button label={preview ? 'Hide formatted preview' : 'Preview formatted text'} selected={preview} onPress={() => setPreview(!preview)} />}
      {preview && !!draft.body && <Card><EntryBody entry={draft} interactive={false} /></Card>}
      <DateTimeField day={draft.day} time={draft.time} onChange={(day, time) => change({ day, time })} />
      <Field label="Category" value={draft.category} onChangeText={category => change({ category })} placeholder="Choose or type a category" />
      <State {...options} />
      <Row>{options.data?.categories.map(category => <Button key={category} label={category} selected={draft.category === category} onPress={() => change({ category })} />)}</Row>
      <Field label="Tags (comma separated)" value={draft.tags} onChangeText={tags => change({ tags })} placeholder="Choose or type tags" />
      <Row>{options.data?.tags.map(tag => {
        const tags = draft.tags.split(',').map(value => value.trim()).filter(Boolean);
        const selected = tags.includes(tag);
        return <Button key={tag} label={tag} selected={selected} onPress={() => change({ tags: (selected ? tags.filter(value => value !== tag) : [...tags, tag]).join(', ') })} />;
      })}</Row>
      <Heading>Mood</Heading>
      <Row>{moods.map(mood => <Button key={mood} label={mood} selected={draft.mood === mood} onPress={() => change({ mood: draft.mood === mood ? '' : mood })} />)}</Row>
      <Heading>Attachments</Heading>
      <Row><Button label="Photo library" disabled={busy || recording} onPress={() => void images('library')} />
        <Button label="Camera" disabled={busy || recording} onPress={() => void images('camera')} /></Row>
      <Recorder onAdd={addAttachment} onBusy={setRecording} disabled={busy} />
      {attachments.map((item, index) => <Card key={item.id}>
        {item.kind === 'audio' ? recording ? <Body muted>Voice note {index + 1}</Body> : <Recording attachment={item} />
          : <Photo file={item.file} />}
        <Button label="Remove attachment" danger disabled={recording} onPress={() => confirm('Remove attachment?', 'Save the entry to apply this change.', () => {
          setAttachments(previous => previous.filter(value => value.id !== item.id)); setDirty(true);
        }, 'Remove')} />
      </Card>)}
      <Row><Button label="Favourite" selected={draft.favourite} onPress={() => change({ favourite: !draft.favourite })} />
        <Button label="Pin entry" selected={draft.pinned} onPress={() => change({ pinned: !draft.pinned })} /></Row>
    </View>
    <Button label={busy ? 'Working…' : 'Save entry'} selected disabled={busy || recording} onPress={() => void save()} />
  </Screen>;
}

export function ComposeScreen() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const load = useCallback(async () => {
    if (id) {
      const entry = await getActivity(id);
      if (!entry) throw new Error('This entry no longer exists.');
      return { entry, initial: draftFor(entry), recovered: false };
    }
    const stored = await AsyncStorage.getItem(draftKey);
    if (stored && !day) {
      try {
        const initial: TextDraft = JSON.parse(stored);
        if (typeof initial.body === 'string' && Array.isArray(initial.mentions)) return { entry: null, initial, recovered: true };
      } catch { /* Start a fresh draft if preferences are unreadable. */ }
    }
    return { entry: null, initial: draftFor(null, day && validDay(day) ? day : undefined), recovered: false };
  }, [id, day]);
  const data = useQuery(load, false);
  if (data.data) return <Composer {...data.data} />;
  return <Screen><ScreenTitle title="Journal editor" /><State {...data} /></Screen>;
}

function EntryBody({ entry, interactive = true }: { entry: Pick<ActivityDetail, 'body' | 'mentions'>; interactive?: boolean }) {
  const mentions = [...entry.mentions].sort((a, b) => a.start - b.start);
  function renderRange(start: number, end: number) {
    const pieces: React.ReactNode[] = [];
    let offset = start;
    for (const mention of mentions) {
      const last = mention.start + mention.label.length;
      if (mention.start < offset || last > end) continue;
      const person = interactive ? mention.person_id : null;
      pieces.push(entry.body.slice(offset, mention.start));
      pieces.push(<Text key={mention.start} accessibilityRole={person ? 'link' : undefined}
        style={{ color: colour.champagne, fontWeight: '600' }}
        onPress={person ? () => router.push({ pathname: '/person', params: { id: person } }) : undefined}>{mention.label}</Text>);
      offset = last;
    }
    pieces.push(entry.body.slice(offset, end));
    return pieces;
  }

  let offset = 0;
  const parts: React.ReactNode[] = [];
  for (const match of entry.body.matchAll(/(\*\*)([^*\n]+)\*\*|(_)([^_\n]+)_/g)) {
    const start = match.index;
    const end = start + match[0].length;
    const marker = match[1] ?? match[3];
    const innerStart = start + marker.length;
    const innerEnd = end - marker.length;
    const cutsMention = mentions.some(item => [start, innerStart, innerEnd, end].some(
      point => point > item.start && point < item.start + item.label.length));
    if (cutsMention) continue;
    parts.push(...renderRange(offset, start));
    parts.push(<Text key={`format-${start}`} style={marker === '**' ? { fontWeight: '700' } : { fontStyle: 'italic' }}>
      {renderRange(innerStart, innerEnd)}
    </Text>);
    offset = end;
  }
  return <Text style={styles.body}>{parts}{renderRange(offset, entry.body.length)}</Text>;
}

export function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(useCallback(() => getActivity(id), [id]));
  const entry = query.data;
  return <Screen>
    <ScreenTitle title="Journal entry" />
    <State {...query} empty={entry === null ? 'This entry no longer exists.' : undefined} />
    {entry && <>
      {entry.title && <Heading>{entry.title}</Heading>}
      <Body muted>{new Date(entry.occurred).toLocaleString()}</Body>
      <Body muted>{[entry.pinned ? 'Pinned' : '', entry.favourite ? 'Favourite' : '', entry.mood, entry.category, ...entry.tags].filter(Boolean).join(' · ')}</Body>
      {!!entry.body && <Card><EntryBody entry={entry} /></Card>}
      {entry.attachments.map(item => item.kind === 'image' ? <Photo key={item.id} file={item.file} /> : <Recording key={item.id} attachment={item} />)}
      <Row><Button label="Edit entry" onPress={() => router.push({ pathname: '/compose', params: { id } })} />
        <Button label="Delete entry" danger onPress={() => confirm('Delete this entry?', 'Its attachments and linked interactions will be removed.', () => {
          void deleteActivity(id).then(() => {
            if (router.canGoBack()) router.back(); else router.replace('/(tabs)/activity');
            void collectMedia().catch(showError);
          }).catch(showError);
        })} /></Row>
    </>}
  </Screen>;
}
