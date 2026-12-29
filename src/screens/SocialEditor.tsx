import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Body, Button, Field, Heading, Row, Screen, ScreenTitle, State, showError, useUnsaved } from '../components/diary/kit';
import { DateTimeField } from '../components/diary/DateTimeField';
import { getManualInteraction, getPerson, relationshipCategories, saveInteraction, saveNote, savePerson, type PersonInput } from '../data/people';
import { parseDateTime, timeField, validDay } from '../domain/dates';
import type { CustomField, Interaction, Note, Person } from '../domain/models';
import { useQuery } from '../hooks/useDiary';
import { collectMedia, pickImages, releaseMedia } from '../services/media';
import { getDateKey } from '../utils/calendar';
import { infoFields } from './Social';

function useCompletion() {
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (finished) {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/social-link');
    }
  }, [finished]);
  return { finished, complete: () => setFinished(true) };
}

const fields = [['name','Display name'],['nickname','Nickname'],['category','Relationship category'], ...infoFields] as const;

function PersonEditor({ person, fields: initialFields }: { person: Person | null; fields: CustomField[] }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(([key]) => [key, person?.[key] ?? ''])));
  const [rank, setRank] = useState(person?.rank?.toString() ?? '');
  const [custom, setCustom] = useState(initialFields);
  const [photo, setPhoto] = useState(person?.photo ?? null);
  const [favourite, setFavourite] = useState(!!person?.favourite);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const { finished, complete } = useCompletion();
  const categories = useQuery(relationshipCategories);
  const owned = useRef(new Set<string>());
  useUnsaved(dirty && !finished, undefined, busy && !finished);
  useEffect(() => {
    const files = owned.current;
    return () => {
      files.forEach(releaseMedia);
      if (files.size) void collectMedia().catch(showError);
    };
  }, []);

  function field(key: string, value: string) {
    setValues(previous => ({ ...previous, [key]: value }));
    setDirty(true);
  }
  async function choosePhoto(source: 'library' | 'camera') {
    setBusy(true);
    try {
      const [file] = await pickImages(source, false);
      if (file) { owned.current.add(file); setPhoto(file); setDirty(true); }
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }
  async function save() {
    setBusy(true);
    try {
      const input = Object.fromEntries(fields.map(([key]) => [key, values[key].trim() || null]));
      if (input.birthday && !validDay(input.birthday)) throw new Error('Enter a valid birthday (YYYY-MM-DD).');
      if (rank.trim() && !/^(10|[1-9])$/.test(rank.trim())) throw new Error('Rank must be between 1 and 10.');
      if (custom.some(item => !item.label.trim() && item.value.trim())) throw new Error('Give every custom detail a label.');
      await savePerson({ ...input, name: input.name ?? '', rank: rank ? Number(rank) : null, photo, favourite: +favourite, archived: person?.archived ?? 0 } as PersonInput,
        custom.filter(item => item.label.trim()).map(item => ({ label: item.label.trim(), value: item.value.trim() })), person?.id);
      complete();
      void collectMedia().catch(showError);
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }
  return <Screen>
    <ScreenTitle title={person ? 'Edit profile' : 'New Social Link'} />
    <Row><Avatar name={values.name || 'New link'} photo={photo} />
      <Button label="Choose photo" disabled={busy} onPress={() => void choosePhoto('library')} />
      <Button label="Camera" disabled={busy} onPress={() => void choosePhoto('camera')} />
      {photo && <Button label="Remove photo" disabled={busy} onPress={() => { setPhoto(null); setDirty(true); }} />}</Row>
    {fields.map(([key, label]) => <Field key={key} label={key === 'birthday' ? 'Birthday (YYYY-MM-DD)' : label}
      editable={!busy} value={values[key]} onChangeText={value => field(key, value)}
      keyboardType={key === 'phone' ? 'phone-pad' : key === 'email' ? 'email-address' : 'default'}
      autoCapitalize={key === 'email' ? 'none' : 'sentences'} multiline={key === 'details'} />)}
    <State {...categories} />
    {!!categories.data?.length && <Row>{categories.data.map(({ name }) => <Button key={name} label={name} disabled={busy}
      selected={values.category === name} onPress={() => field('category', name)} />)}</Row>}
    <Field label="Social Link rank (1–10)" keyboardType="number-pad" editable={!busy} value={rank} onChangeText={value => { setRank(value); setDirty(true); }} />
    <Heading>Custom details</Heading>
    {custom.map((item, index) => <Row key={index}>
      <Field label={`Label ${index + 1}`} value={item.label} editable={!busy} onChangeText={label => { setCustom(previous => previous.map((value, i) => i === index ? { ...value, label } : value)); setDirty(true); }} />
      <Field label={`Value ${index + 1}`} value={item.value} editable={!busy} onChangeText={value => { setCustom(previous => previous.map((field, i) => i === index ? { ...field, value } : field)); setDirty(true); }} />
      <Button label="Remove field" disabled={busy} onPress={() => { setCustom(previous => previous.filter((_, i) => i !== index)); setDirty(true); }} />
    </Row>)}
    <Row><Button label="Add custom field" disabled={busy} onPress={() => { setCustom(previous => [...previous, { label: '', value: '' }]); setDirty(true); }} />
      <Button label="Favourite" selected={favourite} disabled={busy} onPress={() => { setFavourite(!favourite); setDirty(true); }} /></Row>
    <Button label={busy ? 'Working…' : 'Save profile'} selected disabled={busy} onPress={() => void save()} />
  </Screen>;
}

export function PersonEditorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const load = useCallback(async () => {
    if (!id) return { person: null, fields: [] };
    const data = await getPerson(id);
    if (!data) throw new Error('This Social Link no longer exists.');
    return data;
  }, [id]);
  const query = useQuery(load, false);
  const { data } = query;
  return data ? <PersonEditor {...data} /> : <Screen><ScreenTitle title="Profile editor" /><State {...query} /></Screen>;
}

function RecordEditor({ person, kind, note, interaction }: { person: Person; kind: string; note?: Note; interaction?: Interaction | null }) {
  const [body, setBody] = useState(note?.body ?? interaction?.body ?? '');
  const [date] = useState(() => new Date(interaction?.occurred ?? Date.now()));
  const [day, setDay] = useState(getDateKey(date));
  const [time, setTime] = useState(timeField(date));
  const [type, setType] = useState(interaction?.kind ?? '');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const { finished, complete } = useCompletion();
  useUnsaved(dirty && !finished, undefined, busy && !finished);
  async function save() {
    setBusy(true);
    try {
      if (kind === 'note') await saveNote(person.id, body, note?.id);
      else {
        const occurred = interaction && day === getDateKey(date) && time === timeField(date) ? interaction.occurred : parseDateTime(day, time);
        await saveInteraction(person.id, occurred, type || null, body.trim() || null, interaction?.id);
      }
      complete();
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }
  return <Screen>
    <ScreenTitle title={kind === 'note' ? 'Private note' : interaction ? 'Edit interaction' : 'Log interaction'} />
    <Body muted>{person.name}</Body>
    {kind === 'interaction' && <>
      <DateTimeField day={day} time={time} disabled={busy} onChange={(nextDay, nextTime) => { setDay(nextDay); setTime(nextTime); setDirty(true); }} />
      <Heading>Interaction type</Heading>
      <Row>{['Met in person','Phone call','Video call','Text message','Other'].map(item =>
        <Button key={item} label={item} disabled={busy} selected={type === item} onPress={() => { setType(type === item ? '' : item); setDirty(true); }} />)}</Row>
    </>}
    <Field label={kind === 'note' ? 'Note' : 'Description (optional)'} multiline value={body} editable={!busy} onChangeText={value => { setBody(value); setDirty(true); }} />
    <Button label={busy ? 'Saving…' : kind === 'note' ? 'Save note' : 'Save interaction'} selected disabled={busy} onPress={() => void save()} />
  </Screen>;
}

export function RecordEditorScreen() {
  const { id, person, kind = 'interaction' } = useLocalSearchParams<{ id?: string; person: string; kind?: string }>();
  const load = useCallback(async () => {
    const profile = await getPerson(person);
    if (!profile) throw new Error('This Social Link no longer exists.');
    const note = kind === 'note' && id ? profile.notes.find(item => item.id === id) : undefined;
    const interaction = kind === 'interaction' && id ? await getManualInteraction(person, id) : null;
    if (id && !note && !interaction) throw new Error('This record no longer exists.');
    return { person: profile.person, note, interaction };
  }, [person, kind, id]);
  const query = useQuery(load, false);
  const { data } = query;
  return data ? <RecordEditor {...data} kind={kind} /> : <Screen><ScreenTitle title="Social Link record" /><State {...query} /></Screen>;
}
