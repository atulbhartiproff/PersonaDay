import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { activityDay, activityOptions, activitySort, listActivities, monthCounts, type ActivityFilters, type FeedEntry } from '../data/activities';
import { listPeople } from '../data/people';
import { Body, Button, Card, Field, Heading, Row, Screen, ScreenTitle, State, styles } from '../components/diary/kit';
import { Photo } from '../components/diary/Media';
import { dateLabel, validDay } from '../domain/dates';
import { colour, space } from '../domain/theme';
import { errorMessage, useDatabaseRevision, useLocalClock, useQuery } from '../hooks/useDiary';
import { addDays, getDateKey, parseDateKey } from '../utils/calendar';

const PAGE = 30;
const sorts = Object.keys(activitySort) as (keyof typeof activitySort)[];

function Filters({ filters, onChange }: { filters: ActivityFilters; onChange: (value: ActivityFilters) => void }) {
  const options = useQuery(activityOptions);
  const loadPeople = useCallback(() => listPeople(), []);
  const people = useQuery(loadPeople);
  const [from, setFrom] = useState(filters.from ?? '');
  const [to, setTo] = useState(filters.to ?? '');
  const [personSearch, setPersonSearch] = useState('');
  const invalid = (!!from && !validDay(from)) || (!!to && !validDay(to)) || (!!from && !!to && from > to);
  return <Card>
    <Heading>Filters</Heading>
    <Field label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} placeholder="Any date" />
    <Field label="Through (YYYY-MM-DD)" value={to} onChangeText={setTo} placeholder="Any date" />
    {invalid && <Body>Enter a valid date range.</Body>}
    <Button label="Apply dates" disabled={invalid} onPress={() => onChange({ ...filters, from: from || undefined, to: to || undefined })} />
    <State {...options} />
    {!!options.data?.categories.length && <><Body>Category</Body><Row>{options.data.categories.map(category =>
      <Button key={category} label={category} selected={filters.category === category} onPress={() => onChange({ ...filters, category: filters.category === category ? undefined : category })} />)}</Row></>}
    {!!options.data?.moods.length && <><Body>Mood</Body><Row>{options.data.moods.map(mood =>
      <Button key={mood} label={mood} selected={filters.mood === mood} onPress={() => onChange({ ...filters, mood: filters.mood === mood ? undefined : mood })} />)}</Row></>}
    {!!options.data?.tags.length && <><Body>Tags</Body><Row>{options.data.tags.map(tag =>
      <Button key={tag} label={tag} selected={filters.tags?.includes(tag)} onPress={() => onChange({ ...filters, tags: filters.tags?.includes(tag) ? filters.tags.filter(value => value !== tag) : [...filters.tags ?? [], tag] })} />)}</Row></>}
    <State {...people} />
    {!!people.data?.length && <>
      <Field label="Filter by mentioned person" value={personSearch} onChangeText={setPersonSearch} placeholder="Search names" />
      <Row>{people.data.filter(person => person.id === filters.person || person.name.toLowerCase().includes(personSearch.toLowerCase())).slice(0, 12).map(person =>
        <Button key={person.id} label={person.nickname ? `${person.name} · ${person.nickname}` : person.name}
          selected={filters.person === person.id} onPress={() => onChange({ ...filters, person: filters.person === person.id ? undefined : person.id })} />)}</Row>
    </>}
    <Row>{([['image','With images'],['audio','With recordings'],['favourite','Favourites'],['pinned','Pinned']] as const).map(([key, label]) =>
      <Button key={key} label={label} selected={filters[key]} onPress={() => onChange({ ...filters, [key]: !filters[key] })} />)}</Row>
    <Button label="Reset filters" onPress={() => { setFrom(''); setTo(''); setPersonSearch(''); onChange({ search: filters.search, sort: filters.sort }); }} />
  </Card>;
}

function Calendar({ day, onDay, today }: { day?: string; onDay: (day?: string) => void; today: string }) {
  const [month, setMonth] = useState((day ?? today).slice(0, 8) + '01');
  const first = parseDateKey(month);
  const next = new Date(first.getFullYear(), first.getMonth() + 1, 1, 12);
  const load = useCallback(() => {
    const date = parseDateKey(month);
    return monthCounts(month, getDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 1, 12)));
  }, [month]);
  const counts = useQuery(load);
  const byDay = new Map(counts.data?.map(item => [item.day, item.count]));
  return <Card>
    <Row>
      <Button label="‹ Month" onPress={() => setMonth(getDateKey(new Date(first.getFullYear(), first.getMonth() - 1, 1, 12)))} />
      <Body>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Body>
      <Button label="Month ›" onPress={() => setMonth(getDateKey(next))} />
    </Row>
    <State {...counts} />
    <View style={sheet.grid}>
      {['S','M','T','W','T','F','S'].map((label, index) => <View key={index} style={sheet.cell}><Text style={sheet.day}>{label}</Text></View>)}
      {Array.from({ length: first.getDay() }, (_, index) => <View key={`empty-${index}`} style={sheet.cell} />)}
      {Array.from({ length: addDays(next, -1).getDate() }, (_, index) => {
        const key = getDateKey(addDays(first, index));
        const count = byDay.get(key) ?? 0;
        return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: day === key }}
          accessibilityLabel={`${dateLabel(key, today)}, ${count} entries`} onPress={() => onDay(key)}
          style={[sheet.cell, key === day && sheet.chosen]}>
          <Text style={[sheet.day, count > 0 && sheet.marked]}>{index + 1}</Text>
          {!!count && <Text style={sheet.count}>{count}</Text>}
        </Pressable>;
      })}
    </View>
    <Row><Button label="All dates" onPress={() => onDay()} />
      {day && <Button label="Write on this date" onPress={() => router.push({ pathname: '/compose', params: { day } })} />}</Row>
  </Card>;
}

export default function ActivityFeed() {
  const clock = useLocalClock();
  const [filters, setFilters] = useState<ActivityFilters>({});
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showSort, setShowSort] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [day, setDay] = useState<string>();
  const revision = useDatabaseRevision();
  const [limit, setLimit] = useState(PAGE);
  const [retry, setRetry] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => { setSearchTerm(search); setLimit(PAGE); }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  const loadKey = useMemo(() => ({
    filters: { ...filters, search: searchTerm, ...(day ? { from: day, to: day } : {}) },
    revision, clock,
  }), [filters, searchTerm, day, revision, clock]);
  const [loaded, setLoaded] = useState<{ key: typeof loadKey; rows: FeedEntry[]; limit: number; error?: string; attempt: number; more?: boolean }>();
  const current = loaded?.key === loadKey ? loaded : undefined;
  const rows = current?.rows ?? [];
  useEffect(() => {
    let active = true;
    const prior = current?.rows ?? [];
    const offset = current && current.limit < limit ? prior.length : 0;
    listActivities(loadKey.filters, offset, limit - offset + 1).then(
      result => {
        if (active) setLoaded({ key: loadKey, rows: [...prior.slice(0, offset), ...result.slice(0, limit - offset)], limit, attempt: retry,
          ...(result.length > limit - offset ? { more: true } : {}) });
      },
      error => { if (active) setLoaded({ key: loadKey, rows: prior, limit, error: errorMessage(error), attempt: retry }); },
    );
    return () => { active = false; };
    // Each requested page reads from the previously rendered page snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey, limit, retry]);
  const query = { loading: current?.limit !== limit || current?.attempt !== retry, error: current?.error, retry: () => setRetry(value => value + 1) };
  const change = (value: ActivityFilters) => { setLimit(PAGE); setFilters(value); };
  const selectDay = (date?: string) => { setLimit(PAGE); setDay(date); };

  return <Screen tab scroll={false}>
    <FlatList data={rows} keyExtractor={entry => entry.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, styles.tabBottom]}
      ListHeaderComponent={<View style={sheet.stack}>
        <ScreenTitle title="Activity" tab />
        <Row><Button label="New entry" selected onPress={() => router.push({ pathname: '/compose', params: day ? { day } : {} })} />
          <Button label="Calendar" selected={calendar} onPress={() => { setCalendar(!calendar); if (calendar) selectDay(); }} />
          <Button label="Statistics" onPress={() => router.push({ pathname: '/statistics', params: { kind: 'journal' } })} /></Row>
        <Field label="Search journal" placeholder="Titles, tags, people…" value={search} onChangeText={setSearch} />
        <Row><Button label="Filters" selected={showFilters} onPress={() => setShowFilters(!showFilters)} />
          <Button label={`Sort · ${filters.sort ?? 'Newest'}`} selected={showSort} onPress={() => setShowSort(!showSort)} /></Row>
        {showFilters && <Filters filters={filters} onChange={change} />}
        {showSort && <Row>{sorts.map(sort => <Button key={sort} label={sort} selected={(filters.sort ?? 'Newest') === sort}
          onPress={() => { change({ ...filters, sort }); setShowSort(false); }} />)}</Row>}
        {calendar && <Calendar day={day} onDay={selectDay} today={clock.day} />}
      </View>}
      renderItem={({ item, index }) => {
        const previous = rows[index - 1];
        const itemDay = activityDay(item);
        const group = !previous || previous.pinned !== item.pinned || activityDay(previous) !== itemDay;
        return <View style={sheet.stack}>
          {group && <Heading>{item.pinned ? 'Pinned · ' : ''}{dateLabel(itemDay, clock.day)}</Heading>}
          <Card>
            <Pressable accessibilityRole="button" style={sheet.preview} onPress={() => router.push({ pathname: '/entry', params: { id: item.id } })}>
              <Text style={sheet.entryTitle}>{item.title || 'Journal entry'}{item.favourite ? '  ★' : ''}</Text>
              {!!item.body && <Text numberOfLines={3} style={styles.body}>{item.body.replace(/\*\*([^*]+)\*\*|_([^_]+)_/g, '$1$2')}</Text>}
              <Body muted>{[new Date(item.occurred).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
                item.mood, item.category, item.tags, item.people, item.audio ? `${item.audio} voice ${item.audio === 1 ? 'note' : 'notes'}` : ''].filter(Boolean).join(' · ')}</Body>
            </Pressable>
            {item.image && <Photo key={item.image} file={item.image} compact />}
          </Card>
        </View>;
      }}
      ListEmptyComponent={<State {...query} empty="Your journal has no entries matching this view." />}
      ListFooterComponent={rows.length ? <View style={sheet.stack}>
        <State {...query} />
        {!query.loading && current?.more && <Button label="Load more entries" onPress={() => setLimit(limit + PAGE)} />}
      </View> : undefined}
    />
  </Screen>;
}

const sheet = StyleSheet.create({
  stack: { gap: space.md, marginBottom: space.md },
  preview: { gap: space.xs, minHeight: 44 },
  entryTitle: { color: colour.text, fontSize: 19, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: colour.elevated, borderRadius: 10, borderWidth: 1, borderColor: colour.mutedGold },
  day: { color: colour.text, fontSize: 15 }, marked: { color: colour.gold, fontWeight: '700' },
  count: { color: colour.champagne, fontSize: 10 },
});
