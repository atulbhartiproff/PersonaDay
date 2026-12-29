import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useCalmMotion } from '../hooks/useAppearance';
import { router, useLocalSearchParams } from 'expo-router';
import { deleteInteraction, deleteNote, deletePerson, getPerson, listPeople, personHistory, relationshipCategories, setArchived } from '../data/people';
import { Arrive, Avatar, Body, Button, Card, Glyph, Meta, Row, Rule, Screen, ScreenTitle, Search, Sheet, State, confirm, showError, styles, useTabPadding } from '../components/diary/kit';
import { freshness, tiers } from '../domain/freshness';
import { colour, font, space } from '../domain/theme';
import type { PersonSummary } from '../domain/models';
import { useLocalClock, useQuery } from '../hooks/useDiary';

export function openPerson(id: string) {
  router.push({ pathname: '/person', params: { id } });
}
export function logInteraction(person: string, id?: string) {
  router.push({ pathname: '/social-record', params: { person, kind: 'interaction', ...(id ? { id } : {}) } });
}

export function PersonCard({ person, today, children, countLabel }: {
  person: PersonSummary; today: string; children?: React.ReactNode; countLabel?: string;
}) {
  const status = freshness(person.last, today);
  const details = [person.nickname, person.category, person.rank ? `Rank ${person.rank}` : null, person.archived ? 'Archived' : null].filter(Boolean);
  const tint = status.tier?.colour === '#09090B' ? colour.mutedText : status.tier?.colour;
  return <Card outline={status.tier?.colour}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${person.name}`} style={sheet.profileRow} onPress={() => openPerson(person.id)}>
      <Avatar name={person.name} photo={person.photo} />
      <View style={sheet.personText}>
        <Text style={sheet.name}>{person.name}{person.favourite ? '  ★' : ''}</Text>
        {!!details.length && <Meta>{details.join(' · ')}</Meta>}
        <Row>{tint && <View style={[sheet.dot, { backgroundColor: status.tier?.colour, borderColor: tint }]} />}
          <Meta>{countLabel ?? `${status.label}${status.days !== null ? ` · ${status.days}d ago` : ''}`}</Meta>
        </Row>
        {!countLabel && <Meta>{person.last !== null ? `${new Date(person.last).toLocaleDateString()} · ` : ''}
          {person.count} {person.count === 1 ? 'interaction' : 'interactions'}</Meta>}
      </View>
      <Glyph name="chevron-forward-outline" size={15} tint={colour.antique} />
    </Pressable>
    {children}
  </Card>;
}

const sorts = ['Name', 'Most recent', 'Oldest', 'Most interactions', 'Rank'] as const;
type Sort = (typeof sorts)[number];

export function DirectoryScreen() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return <Directory key={view ?? 'active'} initialArchive={view === 'archived' ? 'Archived' : 'Active'} />;
}

function Directory({ initialArchive }: { initialArchive: string }) {
  const tabPadding = useTabPadding();
  const reduced = useCalmMotion();
  const [seen] = useState(() => new Set<string>());
  const { day } = useLocalClock();
  const [search, setSearch] = useState('');
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [archive, setArchive] = useState(initialArchive);
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('Name');
  const people = useQuery(useCallback(() => listPeople(search), [search]));
  const categories = useQuery(relationshipCategories);
  const source = people.data ?? people.previous;
  const rows = useMemo(() => {
    const items = (source ?? []).filter(person => (archive === 'All' || !!person.archived === (archive === 'Archived'))
      && (!category || category.toLowerCase() === person.category?.toLowerCase())
      && (!status || freshness(person.last, day).label === status));
    items.sort((a, b) => {
      if (sort === 'Most recent') return (b.last ?? -Infinity) - (a.last ?? -Infinity) || a.name.localeCompare(b.name);
      if (sort === 'Oldest') return (a.last ?? Infinity) - (b.last ?? Infinity) || a.name.localeCompare(b.name);
      if (sort === 'Most interactions') return b.count - a.count || a.name.localeCompare(b.name);
      if (sort === 'Rank') return (b.rank ?? 0) - (a.rank ?? 0) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });
    return items;
  }, [source, archive, category, status, sort, day]);

  return <Screen tab scroll={false} enter>
    <Animated.FlatList itemLayoutAnimation={!reduced ? LinearTransition : undefined} data={rows} keyExtractor={person => person.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, tabPadding, { gap: 0 }]}
      ListHeaderComponent={<View style={sheet.header}>
        <ScreenTitle title="Social Link" tab actions={<Button label="Add person" icon="person-add-outline" iconOnly primary tactile onPress={() => router.push('/edit-person')} />} />
        <Search label="Search Social Links" value={search} onChange={setSearch} placeholder="Find someone" />
        <Row><Button label={archive === 'Active' ? 'Filters' : archive} icon="options-outline"
          selected={!!category || !!status || archive !== 'Active'} onPress={() => setFilterOpen(true)} />
          <Button label={sort} icon="swap-vertical-outline" onPress={() => setSortOpen(true)} />
          <Button label="Social statistics" icon="stats-chart-outline" iconOnly onPress={() => router.push({ pathname: '/statistics', params: { kind: 'social' } })} />
        </Row>
      </View>}
      renderItem={({ item, index }) => <Arrive index={index} remember={seen} id={item.id}><View style={sheet.stack}><PersonCard person={item} today={day} /></View></Arrive>}
      ListEmptyComponent={<State {...people} empty={search ? "No Social Links match your search." : "No Social Links in this view."} />}
    />
    {filterOpen && <Sheet title="Filter Social Links" close={() => setFilterOpen(false)}>
      <Row>{['Active','Archived','All'].map(item => <Button key={item} label={item} selected={archive === item} onPress={() => setArchive(item)} />)}</Row>
      <Rule label="Relationship category" /><State {...categories} />
      <Row>{['', ...categories.data?.map(item => item.name) ?? []].map(item => <Button key={item} label={item || 'Any category'} selected={category === item} onPress={() => setCategory(item)} />)}</Row>
      <Rule label="Freshness" />
      <Row>{['','No interactions yet',...tiers.map(tier => tier.label)].map(item => <Button key={item} label={item || 'Any freshness'} selected={status === item} onPress={() => setStatus(item)} />)}</Row>
    </Sheet>}
    {sortOpen && <Sheet title="Sort Social Links" close={() => setSortOpen(false)}>
      <Row>{sorts.map(item => <Button key={item} label={item} selected={sort === item} onPress={() => { setSort(item); setSortOpen(false); }} />)}</Row>
    </Sheet>}
  </Screen>;
}

const infoFields = [
  ['phone','Phone'], ['email','Email'], ['birthday','Birthday'], ['occupation','Occupation'],
  ['location','Location'], ['details','Personal details'], ['interests','Interests'], ['likes','Likes'], ['dislikes','Dislikes'],
] as const;
export { infoFields };

export function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { day } = useLocalClock();
  const [notesOpen, setNotesOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [limit, setLimit] = useState(20);
  const profile = useQuery(useCallback(() => getPerson(id), [id]));
  const history = useQuery(useCallback(() => personHistory(id, limit, 0), [id, limit]));
  const data = profile.data ?? profile.previous;
  const noteRoute = (note?: string) => router.push({ pathname: '/social-record', params: { person: id, kind: 'note', ...(note ? { id: note } : {}) } });
  return <Screen>
    <ScreenTitle title={data?.person.name ?? 'Social Link'} />
    <State {...profile} empty={data === null ? 'This profile no longer exists.' : undefined} />
    {data && <>
      <Card outline={freshness(data.person.last, day).tier?.colour}>
        <Row><Avatar name={data.person.name} photo={data.person.photo} />
          <Body>{[data.person.nickname, data.person.category, data.person.rank ? `Rank ${data.person.rank}` : null,
            data.person.favourite ? 'Favourite' : null, data.person.archived ? 'Archived' : null].filter(Boolean).join(' · ') || 'Social Link'}</Body></Row>
        <Body>{freshness(data.person.last, day).label}{data.person.last !== null ? ` · ${freshness(data.person.last, day).days} days ago` : ''}</Body>
        <Body muted>{data.person.last === null ? '' : `Last recorded ${new Date(data.person.last).toLocaleString()} · `}{data.person.count} recorded interactions</Body>
        <Row><Button label="Log interaction" icon="add" primary onPress={() => logInteraction(id)} />
          <Button label="Edit profile" icon="create-outline" onPress={() => router.push({ pathname: '/edit-person', params: { id } })} /></Row>
      </Card>
      {(infoFields.some(([field]) => data.person[field]) || data.fields.length > 0) && <Card>
        <Button label="Profile information" icon={infoOpen ? 'chevron-up' : 'chevron-down'} selected={infoOpen} onPress={() => setInfoOpen(!infoOpen)} />
        {infoOpen && <>
        {infoFields.map(([field, label]) => data.person[field] && <View key={field}><Body muted>{label}</Body><Body>{data.person[field]}</Body></View>)}
        {data.fields.map(field => <View key={field.label}><Body muted>{field.label}</Body><Body>{field.value}</Body></View>)}
        </>}
      </Card>}
      <Row><Button label={`Private notes · ${data.notes.length}`} icon={notesOpen ? 'chevron-up' : 'chevron-down'}
        selected={notesOpen} onPress={() => setNotesOpen(!notesOpen)} />
        <Button label="Add private note" icon="add" iconOnly onPress={() => noteRoute()} /></Row>
      {notesOpen && <>
      {!data.notes.length && <State empty="No private notes yet." />}
      {data.notes.map(note => <Card key={note.id}>
        <Body>{note.body}</Body>
        <Body muted>{`Created ${new Date(note.created).toLocaleString()}`}{note.modified !== note.created ? ` · Edited ${new Date(note.modified).toLocaleString()}` : ''}</Body>
        <Row><Button label="Edit note" onPress={() => noteRoute(note.id)} />
          <Button label="Delete note" danger onPress={() => confirm('Delete private note?', 'This note will be permanently removed.', () => void deleteNote(note.id).catch(showError))} /></Row>
      </Card>)}
      </>}
      <Rule label="Interaction history" />
      <State {...history} empty={history.data?.length === 0 ? 'No interactions recorded yet.' : undefined} />
      {history.data?.map(item => <Card key={`${item.activity_id ? 'entry' : 'manual'}-${item.id}`}>
        <Body>{item.activity_id ? 'Mentioned in Activity' : item.kind || 'Manual interaction'}</Body>
        <Body muted>{new Date(item.occurred).toLocaleString()}</Body>
        {!!item.body && <Body>{item.body}</Body>}
        {item.activity_id ? <Button label="Open journal entry" onPress={() => router.push({ pathname: '/entry', params: { id: item.id } })} />
          : <Row><Button label="Edit interaction" onPress={() => logInteraction(id, item.id)} />
            <Button label="Delete interaction" danger onPress={() => confirm('Delete interaction?', 'Freshness will be recalculated from the remaining records.', () => void deleteInteraction(item.id).catch(showError))} /></Row>}
      </Card>)}
      {history.data?.length === limit && <Button label="Load earlier interactions" onPress={() => setLimit(limit + 20)} />}
      <Row>
        <Button label={data.person.archived ? 'Unarchive profile' : 'Archive profile'} onPress={() => {
          if (data.person.archived) void setArchived(id, false).catch(showError);
          else confirm('Archive profile?', 'The person will move to the archived directory and leave reconnect suggestions.', () => void setArchived(id, true).catch(showError), 'Archive');
        }} />
        <Button label="Delete profile" danger onPress={() => confirm('Delete this Social Link?', 'Private notes and manual interactions will be deleted. Historical mention text will stay in your journal.', () => {
          void deletePerson(id).then(() => {
            if (router.canGoBack()) router.back(); else router.replace('/(tabs)/social-link');
            void import('../services/media').then(module => module.collectMedia()).catch(showError);
          }).catch(showError);
        })} />
      </Row>
    </>}
  </Screen>;
}
const sheet = StyleSheet.create({
  stack: { marginBottom: space.md },
  header: { gap: space.sm, marginBottom: space.md },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  name: { color: colour.champagne, fontFamily: font.heading, fontSize: 19 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1 },
  personText: { flex: 1, gap: space.xs },
});
