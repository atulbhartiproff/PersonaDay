import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { deleteInteraction, deleteNote, deletePerson, getPerson, listPeople, personHistory, relationshipCategories, setArchived } from '../data/people';
import { Avatar, Body, Button, Card, Field, Heading, Row, Screen, ScreenTitle, State, confirm, showError, styles } from '../components/diary/kit';
import { freshness, tiers } from '../domain/freshness';
import { space } from '../domain/theme';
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
  return <Card outline={status.tier?.colour}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${person.name}`} style={styles.row} onPress={() => openPerson(person.id)}>
      <Avatar name={person.name} photo={person.photo} />
      <View style={sheet.personText}>
        <Heading>{person.name}{person.favourite ? '  ★' : ''}</Heading>
        <Body muted>{[person.nickname, person.category, person.rank ? `Rank ${person.rank}` : null, person.archived ? 'Archived' : null].filter(Boolean).join(' · ') || 'Social Link'}</Body>
      </View>
    </Pressable>
    {countLabel ? <Body>{countLabel}</Body> : <>
      <Body>{status.label}{status.days !== null ? ` · ${status.days} ${status.days === 1 ? 'day' : 'days'} ago` : ''}</Body>
      <Body muted>{person.last === null ? '' : `${new Date(person.last).toLocaleDateString()} · `}{person.count} {person.count === 1 ? 'interaction' : 'interactions'}</Body>
    </>}
    {children}
  </Card>;
}

const sorts = ['Name', 'Most recent', 'Oldest', 'Most interactions', 'Rank'] as const;
type Sort = (typeof sorts)[number];

export function DirectoryScreen() {
  const { day } = useLocalClock();
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [archive, setArchive] = useState('Active');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('Name');
  const people = useQuery(useCallback(() => listPeople(search), [search]));
  const categories = useQuery(relationshipCategories);
  const rows = useMemo(() => {
    const items = (people.data ?? []).filter(person => (archive === 'All' || !!person.archived === (archive === 'Archived'))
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
  }, [people.data, archive, category, status, sort, day]);

  return <Screen tab scroll={false}>
    <FlatList data={rows} keyExtractor={person => person.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, styles.tabBottom]}
      ListHeaderComponent={<View style={sheet.stack}>
        <ScreenTitle title="Social Link" tab />
        <Row><Button label="Add person" selected onPress={() => router.push('/edit-person')} />
          <Button label="Statistics" onPress={() => router.push({ pathname: '/statistics', params: { kind: 'social' } })} /></Row>
        <Field label="Search Social Links" value={search} onChangeText={setSearch} placeholder="Name, nickname, relationship…" />
        <Button label="Filters and sorting" selected={filterOpen} onPress={() => setFilterOpen(!filterOpen)} />
        {filterOpen && <Card>
          <Heading>Directory view</Heading>
          <Row>{['Active','Archived','All'].map(item => <Button key={item} label={item} selected={archive === item} onPress={() => setArchive(item)} />)}</Row>
          <Body>Relationship category</Body>
          <State {...categories} />
          <Row>{['', ...categories.data?.map(item => item.name) ?? []].map(item => <Button key={item} label={item || 'Any category'} selected={category === item} onPress={() => setCategory(item)} />)}</Row>
          <Body>Freshness</Body>
          <Row>{['','No interactions yet',...tiers.map(tier => tier.label)].map(item => <Button key={item} label={item || 'Any freshness'} selected={status === item} onPress={() => setStatus(item)} />)}</Row>
          <Body>Sort by</Body>
          <Row>{sorts.map(item => <Button key={item} label={item} selected={sort === item} onPress={() => setSort(item)} />)}</Row>
        </Card>}
      </View>}
      renderItem={({ item }) => <View style={sheet.stack}><PersonCard person={item} today={day} /></View>}
      ListEmptyComponent={<State {...people} empty="No Social Links match this view. Add someone to begin a relationship journal." />}
    />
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
  const [limit, setLimit] = useState(20);
  const profile = useQuery(useCallback(() => getPerson(id), [id]));
  const history = useQuery(useCallback(() => personHistory(id, limit, 0), [id, limit]));
  const data = profile.data;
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
        <Row><Button label="Log interaction" selected onPress={() => logInteraction(id)} />
          <Button label="Edit profile" onPress={() => router.push({ pathname: '/edit-person', params: { id } })} /></Row>
      </Card>
      {(infoFields.some(([field]) => data.person[field]) || data.fields.length > 0) && <Card>
        <Heading>Profile information</Heading>
        {infoFields.map(([field, label]) => data.person[field] && <View key={field}><Body muted>{label}</Body><Body>{data.person[field]}</Body></View>)}
        {data.fields.map(field => <View key={field.label}><Body muted>{field.label}</Body><Body>{field.value}</Body></View>)}
      </Card>}
      <Heading>Private notes</Heading>
      <Button label="Add private note" onPress={() => noteRoute()} />
      {!data.notes.length && <State empty="No private notes yet." />}
      {data.notes.map(note => <Card key={note.id}>
        <Body>{note.body}</Body>
        <Body muted>{`Created ${new Date(note.created).toLocaleString()}`}{note.modified !== note.created ? ` · Edited ${new Date(note.modified).toLocaleString()}` : ''}</Body>
        <Row><Button label="Edit note" onPress={() => noteRoute(note.id)} />
          <Button label="Delete note" danger onPress={() => confirm('Delete private note?', 'This note will be permanently removed.', () => void deleteNote(note.id).catch(showError))} /></Row>
      </Card>)}
      <Heading>Interaction history</Heading>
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
  stack: { gap: space.md, marginBottom: space.md },
  personText: { flex: 1, gap: space.xs },
});
