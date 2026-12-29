import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { arcana, type Arcana } from '../domain/arcana';
import { addDays, getDateKey, parseDateKey } from '../utils/calendar';
import { dayBounds } from '../domain/dates';
import { colour, motion, radius, space } from '../domain/theme';
import { getReading, readingHistory, reconnectPeople, revealReading, type Reading } from '../data/tarot';
import { connectionsToday, listPeople } from '../data/people';
import { Body, Button, Card, Heading, Row, Screen, ScreenTitle, State, showError } from '../components/diary/kit';
import { useLocalClock, useQuery } from '../hooks/useDiary';
import { logInteraction, PersonCard } from './Social';

function CardArt({ card }: { card?: Arcana }) {
  return <View style={sheet.frame} accessible accessibilityLabel={card ? `Card ${card.numeral}, ${card.name}` : 'Face-down tarot card'}>
    <View style={sheet.inner}>
      <Text style={sheet.ornament}>{card?.numeral ?? '✦'}</Text>
      <View style={[sheet.ring, card && { borderStyle: card.id % 2 ? 'dotted' : 'solid' }]}>
        <Text style={sheet.emblem}>{card?.emblem ?? '✷'}</Text>
      </View>
      <Text style={sheet.name}>{card?.name ?? 'Major Arcana'}</Text>
      <Text style={sheet.ornament}>· ✧ ·</Text>
    </View>
  </View>;
}
function Interpretation({ reading }: { reading: Reading }) {
  const card = arcana[reading.card];
  return <Card>
    <Heading>{card.meaning}</Heading>
    <Body>{reading.interpretation}</Body>
    <Body muted>{card.keywords.join(' · ')}</Body>
    <Heading>Reflect</Heading><Body>{card.reflection}</Body>
    <Heading>Try today</Heading><Body>{card.action}</Body>
    <Heading>Relationships</Heading><Body>{card.relationship}</Body>
  </Card>;
}
function DailyCard({ day, stored }: { day: string; stored: Reading | null }) {
  const [animate, setAnimate] = useState(false);
  const [busy, setBusy] = useState(false);
  const progress = useSharedValue(stored ? 1 : 0);
  const reading = stored;
  const front = useAnimatedStyle(() => {
    const angle = interpolate(progress.value, [0,1], [180,360]);
    return { transform: [{ perspective: 800 }, { rotateY: `${angle}deg` }], opacity: progress.value >= 0.5 ? 1 : 0 };
  });
  const back = useAnimatedStyle(() => {
    const angle = interpolate(progress.value, [0,1], [0,180]);
    return { transform: [{ perspective: 800 }, { rotateY: `${angle}deg` }], opacity: progress.value < 0.5 ? 1 : 0 };
  });
  const details = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0,0.6,1], [0,0,1]) }));
  const revealed = !!reading;
  useEffect(() => {
    if (revealed && animate) progress.set(withTiming(1, { duration: motion.reveal, reduceMotion: ReduceMotion.System }));
    else progress.set(revealed ? 1 : 0);
  }, [animate, revealed, progress]);

  async function reveal() {
    if (busy || reading) return;
    setBusy(true);
    setAnimate(true);
    try {
      await revealReading(day);
      if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }

  return <>
    <View style={sheet.stage}>
      <Animated.View style={[sheet.face, back]} accessibilityElementsHidden={!!reading} importantForAccessibility={reading ? 'no-hide-descendants' : 'auto'}>
        <Pressable accessibilityRole="button" accessibilityLabel="Reveal today's Arcana" disabled={busy || !!reading}
          onPress={() => void reveal()}><CardArt /></Pressable>
      </Animated.View>
      {reading && <Animated.View pointerEvents="none" style={[sheet.face, front]}><CardArt card={arcana[reading.card]} /></Animated.View>}
    </View>
    {!reading ? <Button label={busy ? 'Drawing…' : 'Reveal today’s card'} selected disabled={busy} onPress={() => void reveal()} />
      : <Animated.View style={details}><Interpretation reading={reading} /></Animated.View>}
  </>;
}
export function TarotsScreen() {
  const local = useLocalClock();
  const day = local.day;
  const [showAll, setShowAll] = useState(false);
  const reading = useQuery(useCallback(() => getReading(day), [day]));
  const connections = useQuery(useCallback(() => connectionsToday(local.day), [local]));
  const people = useQuery(useCallback(() => listPeople('', false), []));
  const cutoff = dayBounds(getDateKey(addDays(parseDateKey(day), -27)))[0];
  const suggestions = reconnectPeople(people.data ?? [], cutoff);
  const current = reading.data === undefined ? reading.previous : reading.data;
  return <Screen tab>
    <ScreenTitle title="Tarots" tab />
    <Row><Heading>Today’s Arcana</Heading><Button label="Reading history" onPress={() => router.push('/reading-history')} /></Row>
    <Body muted>For entertainment and personal reflection.</Body>
    {current !== undefined ? <DailyCard key={day} day={day} stored={current} /> : <State {...reading} />}
    <Heading>Today’s Connections</Heading>
    <State {...connections} empty={connections.data?.length === 0 ? 'No connections recorded today.' : undefined} />
    {connections.data?.map(person => <PersonCard key={person.id} person={person} today={day}
      countLabel={`${person.count} ${person.count === 1 ? 'interaction' : 'interactions'} today`} />)}
    <Heading>Reconnect</Heading>
    <State {...people} empty={people.data && !suggestions.overdue.length ? 'No Social Links are in the three oldest freshness tiers.' : undefined} />
    {suggestions.overdue.slice(0, showAll ? undefined : 4).map(person => <PersonCard key={person.id} person={person} today={day}>
      <Body muted>If you’d like to reconnect, send a short note or suggest a time to catch up.</Body>
      <Button label="Log interaction" onPress={() => logInteraction(person.id)} />
    </PersonCard>)}
    {suggestions.overdue.length > 4 && <Button label={showAll ? 'Show fewer suggestions' : 'View all suggestions'} onPress={() => setShowAll(!showAll)} />}
    {!!suggestions.unrecorded.length && <>
      <Heading>First recorded interactions</Heading>
      <Body muted>{suggestions.unrecorded.length} {suggestions.unrecorded.length === 1 ? 'person has' : 'people have'} no recorded interactions.</Body>
      {suggestions.unrecorded.slice(0, 3).map(person => <PersonCard key={person.id} person={person} today={day}>
        <Button label="Log interaction" onPress={() => logInteraction(person.id)} />
      </PersonCard>)}
      {suggestions.unrecorded.length > 3 && <Button label="Open Social Link directory" onPress={() => router.navigate('/(tabs)/social-link')} />}
    </>}
  </Screen>;
}

export function HistoryScreen() {
  const [limit, setLimit] = useState(20);
  const history = useQuery(useCallback(() => readingHistory(limit), [limit]));
  return <Screen><ScreenTitle title="Reading history" />
    <State {...history} empty={history.data?.length === 0 ? 'Revealed cards will appear here.' : undefined} />
    {history.data?.map(reading => <Card key={reading.day}>
      <Heading>{arcana[reading.card].name}</Heading>
      <Body muted>{parseDateKey(reading.day).toLocaleDateString()}</Body>
      <Body>{reading.interpretation}</Body>
      <Button label="Read card" onPress={() => router.push({ pathname: '/reading', params: { day: reading.day } })} />
    </Card>)}
    {history.data?.length === limit && <Button label="Load earlier readings" onPress={() => setLimit(limit + 20)} />}
  </Screen>;
}
export function ReadingScreen() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const query = useQuery(useCallback(() => getReading(day), [day]));
  return <Screen><ScreenTitle title="Daily reading" /><State {...query} empty={query.data === null ? 'No reading was recorded for this date.' : undefined} />
    {query.data && <Animated.View entering={FadeIn.duration(motion.fade).reduceMotion(ReduceMotion.System)} style={{ gap: space.lg }}>
      <Body muted>{parseDateKey(day).toLocaleDateString()}</Body>
      <CardArt card={arcana[query.data.card]} /><Interpretation reading={query.data} />
    </Animated.View>}
  </Screen>;
}
const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';
const sheet = StyleSheet.create({
  stage: { width: '100%', height: 300, alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', backfaceVisibility: 'hidden' },
  frame: { alignSelf: 'center', width: 190, minHeight: 270, padding: space.sm, borderRadius: radius.card, borderWidth: 1, borderColor: colour.mutedGold, backgroundColor: colour.card },
  inner: { flex: 1, minHeight: 252, borderWidth: 1, borderColor: colour.border, borderRadius: radius.control, alignItems: 'center',
    justifyContent: 'space-evenly', padding: space.sm, backgroundColor: colour.secondary },
  ornament: { fontFamily: serif, color: colour.champagne, fontSize: 19 },
  ring: { height: 100, width: 100, borderRadius: 50, borderColor: colour.mutedGold, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colour.background },
  emblem: { fontSize: 50, color: colour.gold },
  name: { fontFamily: serif, textAlign: 'center', color: colour.text, fontSize: 19 },
});
