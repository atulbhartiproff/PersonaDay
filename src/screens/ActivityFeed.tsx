import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useCalmMotion } from '../hooks/useAppearance';
import { router } from 'expo-router';
import { activityDay, activityOptions, activitySort, listActivities, monthCounts, type ActivityFilters, type FeedEntry } from '../data/activities';
import { getAppPreference } from '../data/preferences';
import { listPeople } from '../data/people';
import { Arrive, Body, Button, Card, Field, Glyph, Heading, Meta, Row, Rule, Screen, ScreenTitle, Search, Sheet, State, styles, useTabPadding } from '../components/diary/kit';
import { Photo } from '../components/diary/Media';
import { dateLabel, validDay } from '../domain/dates';
import { colour, font, space } from '../domain/theme';
import { errorMessage, useDatabaseRevision, useLocalClock, useQuery } from '../hooks/useDiary';
import { addDays, getDateKey, parseDateKey } from '../utils/calendar';

const PAGE = 30;
const getSort = () => getAppPreference('activity:sort');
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

function Calendar({ day, onDay, today, onCreate }: { day?: string; onDay: (day?: string) => void; today: string; onCreate: (day: string) => void }) {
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
      {day && <Button label="Write on this date" onPress={() => onCreate(day)} />}</Row>
  </Card>;
}

export default function ActivityFeed() {
  const clock = useLocalClock();
  const preferred = useQuery(getSort);
  const defaultSort = sorts.find(sort => sort === (preferred.data ?? preferred.previous)) ?? 'Newest';
  const tabPadding = useTabPadding();
  const reduced = useCalmMotion();
  const [seen] = useState(() => new Set<string>());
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
    filters: { sort: defaultSort, ...filters, search: searchTerm, ...(day ? { from: day, to: day } : {}) },
    revision, clock,
  }), [filters, defaultSort, searchTerm, day, revision, clock]);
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

  const count = [filters.from || filters.to, filters.category, filters.mood, filters.person, filters.image, filters.audio,
    filters.favourite, filters.pinned].filter(Boolean).length + (filters.tags?.length ?? 0);
  return <Screen tab scroll={false}>
    <Animated.FlatList itemLayoutAnimation={!reduced ? LinearTransition : undefined} data={rows} keyExtractor={entry => entry.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, tabPadding, { gap: 0 }]}
      ListHeaderComponent={<View style={sheet.header}>
        <ScreenTitle title="Activity" tab actions={<Button label="New entry" icon="add" iconOnly primary tactile
          onPress={() => router.push({ pathname: '/compose', params: day ? { day } : {} })} />} />
        <Search label="Search journal" placeholder="Search your journal" value={search} onChange={setSearch} />
        <Row>
          <Button label={count ? `Filters · ${count}` : 'Filters'} icon="options-outline" selected={count > 0} onPress={() => setShowFilters(true)} />
          <Button label={filters.sort ?? defaultSort} icon="swap-vertical-outline" onPress={() => setShowSort(true)} />
          <Button label="Calendar" icon="calendar-outline" iconOnly selected={!!day} onPress={() => setCalendar(true)} />
          <Button label="Journal statistics" icon="stats-chart-outline" iconOnly onPress={() => router.push({ pathname: '/statistics', params: { kind: 'journal' } })} />
          {day && <Button label={`${day} ×`} selected onPress={() => selectDay()} />}
        </Row>
      </View>}
      renderItem={({ item, index }) => {
        const previous = rows[index - 1];
        const itemDay = activityDay(item);
        const group = !previous || previous.pinned !== item.pinned || activityDay(previous) !== itemDay;
        const links = JSON.parse(item.links) as { id: string; name: string }[];
        const time = new Date(item.occurred).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        const text = item.body.replace(/\*\*([^*]+)\*\*|_([^_]+)_/g, '$1$2');
        return <Arrive index={index} remember={seen} id={item.id}><View style={sheet.stack}>
          {group && <Rule label={`${item.pinned ? 'Pinned · ' : ''}${dateLabel(itemDay, clock.day)}`} />}
          <Card>
            <View style={sheet.cardLine}>
              <Pressable accessibilityRole="button" style={sheet.preview} onPress={() => router.push({ pathname: '/entry', params: { id: item.id } })}>
                <Row><Meta>{time}</Meta>{!!item.pinned && <Glyph name="pin-outline" size={13} />}{!!item.favourite && <Glyph name="star" size={12} />}</Row>
                <Text style={sheet.entryTitle}>{item.title || 'Journal entry'}</Text>
                {!!text && <Text numberOfLines={3} style={styles.body}>{text}</Text>}
              </Pressable>
              {item.image && <Photo key={item.image} file={item.image} compact />}
            </View>
            <Row>
              {!!item.mood && <Text style={sheet.token}>◈ {item.mood}</Text>}
              {!!item.category && <Text style={sheet.token}>{item.category}</Text>}
              {!!item.tags && <Meta>{item.tags}</Meta>}
              {!!item.audio && <><Glyph name="mic-outline" size={14} /><Meta>{item.audio} voice {item.audio === 1 ? 'note' : 'notes'}</Meta></>}
            </Row>
            {!!links.length && <Row>{links.map(person => <Button key={person.id} label={`@${person.name}`}
              onPress={() => router.push({ pathname: '/person', params: { id: person.id } })} />)}</Row>}
          </Card>
        </View></Arrive>;
      }}
      ListEmptyComponent={<State {...query} empty={search || count || day ? "No entries match this view." : "Your journal begins with a first entry."} />}
      ListFooterComponent={rows.length ? <View style={sheet.stack}>
        <State {...query} />
        {!query.loading && current?.more && <Button label="Load more entries" onPress={() => setLimit(limit + PAGE)} />}
      </View> : undefined}
    />
    {showFilters && <Sheet title="Filter entries" close={() => setShowFilters(false)}><Filters filters={filters} onChange={change} /></Sheet>}
    {showSort && <Sheet title="Sort entries" close={() => setShowSort(false)}><Row>{sorts.map(sort =>
      <Button key={sort} label={sort} selected={(filters.sort ?? defaultSort) === sort}
        onPress={() => { change({ ...filters, sort }); setShowSort(false); }} />)}</Row></Sheet>}
    {calendar && <Sheet title="Journal calendar" close={() => setCalendar(false)}>
      <Calendar day={day} onDay={selectDay} today={clock.day} onCreate={date => {
        setCalendar(false); router.push({ pathname: '/compose', params: { day: date } });
      }} />
    </Sheet>}
  </Screen>;
}

const sheet = StyleSheet.create({
  header: { gap: space.sm, marginBottom: space.md },
  stack: { gap: space.sm, marginBottom: space.md },
  cardLine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  token: { color: colour.champagne, fontSize: 11, backgroundColor: colour.elevated, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 },
  preview: { flex: 1, gap: space.xs, minHeight: 44 },
  entryTitle: { color: colour.text, fontSize: 19, fontFamily: font.heading },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: colour.elevated, borderRadius: 10, borderWidth: 1, borderColor: colour.mutedGold },
  day: { color: colour.text, fontSize: 15 }, marked: { color: colour.gold, fontWeight: '700' },
  count: { color: colour.champagne, fontSize: 10 },
});
