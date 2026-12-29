import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { arcana } from '../domain/arcana';
import { addDays, getDateKey, parseDateKey } from '../utils/calendar';
import { dayBounds } from '../domain/dates';
import { colour, font, motion, space } from '../domain/theme';
import { getReading, readingHistory, reconnectPeople, revealReading, type Reading } from '../data/tarot';
import { connectionsToday, listPeople } from '../data/people';
import { Body, Button, Card, Glyph, Heading, Meta, Row, Rule, Screen, ScreenTitle, State, showError } from '../components/diary/kit';
import { getAppPreference } from '../data/preferences';
import { useCalmMotion } from '../hooks/useAppearance';
import { CardArt, useCardWidth } from '../components/diary/ArcanaArt';
import { useLocalClock, useQuery } from '../hooks/useDiary';
import { logInteraction, PersonCard } from './Social';

const getReveal = () => getAppPreference('tarot:animate');

function Interpretation({ reading }: { reading: Reading }) {
  const card = arcana[reading.card];
  return <View style={sheet.editorial}>
    <Text style={sheet.cardName}>{card.name}</Text>
    <Meta>{card.meaning}</Meta>
    <Body>{reading.interpretation}</Body>
    <Row>{card.keywords.map(keyword => <Text key={keyword} style={sheet.keyword}>{keyword}</Text>)}</Row>
    <Rule />
    <Row><Glyph name="moon-outline" /><Heading>Reflect</Heading></Row><Body>{card.reflection}</Body>
    <Row><Glyph name="sunny-outline" /><Heading>Try today</Heading></Row><Body>{card.action}</Body>
    <Row><Glyph name="heart-outline" /><Heading>Relationships</Heading></Row><Body>{card.relationship}</Body>
  </View>;
}
function DailyCard({ day, stored }: { day: string; stored: Reading | null }) {
  const width = useCardWidth();
  const reduced = useCalmMotion();
  const revealPreference = useQuery(getReveal);
  const permitsAnimation = !reduced && (revealPreference.data ?? revealPreference.previous) !== 'false';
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
  const glint = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.53, 0.69, 1], [0, 0, 0.7, 0]),
    transform: [{ scale: interpolate(progress.value, [0, 0.65, 1], [0.9, 1, 1.04]) }],
  }));
  const revealed = !!reading;
  useEffect(() => {
    if (revealed && animate && permitsAnimation) progress.set(withTiming(1, { duration: motion.reveal, reduceMotion: ReduceMotion.System }));
    else progress.set(revealed ? 1 : 0);
  }, [animate, revealed, progress, permitsAnimation]);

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
    <View style={[sheet.stage, { height: width * 324 / 220 }]}>
      <Animated.View style={[sheet.face, back]} accessibilityElementsHidden={!!reading} importantForAccessibility={reading ? 'no-hide-descendants' : 'auto'}>
        <Pressable accessibilityRole="button" accessibilityLabel="Reveal today's Arcana" disabled={busy || !!reading}
          onPress={() => void reveal()}><CardArt width={width} /></Pressable>
      </Animated.View>
      {reading && <Animated.View pointerEvents="none" style={[sheet.face, front]}><CardArt card={arcana[reading.card]} width={width} />
        {permitsAnimation && <Animated.View style={[sheet.glint, glint]} />}
      </Animated.View>}
    </View>
    {!reading ? <Button label={busy ? 'Drawing…' : 'Reveal today’s card'} primary icon="sparkles-outline" disabled={busy} onPress={() => void reveal()} />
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
  return <Screen tab enter>
    <ScreenTitle title="Tarots" tab actions={<Button label="Reading history" icon="book-outline" iconOnly onPress={() => router.push('/reading-history')} />} />
    <Rule label={parseDateKey(day).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} />
    {current !== undefined ? <DailyCard key={day} day={day} stored={current} /> : <State {...reading} />}
    <Rule label="Today’s connections" />
    <State {...connections} empty={connections.data?.length === 0 ? 'No connections recorded today.' : undefined} />
    {connections.data?.map(person => <PersonCard key={person.id} person={person} today={day}
      countLabel={`${person.count} ${person.count === 1 ? 'interaction' : 'interactions'} today`} />)}
    <Rule label="Reconnect" />
    <State {...people} empty={people.data && !suggestions.overdue.length ? 'No reconnect suggestions today.' : undefined} />
    {suggestions.overdue.slice(0, showAll ? undefined : 4).map(person => <PersonCard key={person.id} person={person} today={day}>
      <Meta>Send a short note or suggest a time to catch up.</Meta>
      <Button label="Log interaction" onPress={() => logInteraction(person.id)} />
    </PersonCard>)}
    {suggestions.overdue.length > 4 && <Button label={showAll ? 'Show fewer suggestions' : 'View all suggestions'} onPress={() => setShowAll(!showAll)} />}
    {!!suggestions.unrecorded.length && <>
      <Rule label="First recorded interactions" />
      <Body muted>{suggestions.unrecorded.length} {suggestions.unrecorded.length === 1 ? 'person has' : 'people have'} no recorded interactions.</Body>
      {suggestions.unrecorded.slice(0, 3).map(person => <PersonCard key={person.id} person={person} today={day}>
        <Button label="Log interaction" onPress={() => logInteraction(person.id)} />
      </PersonCard>)}
      {suggestions.unrecorded.length > 3 && <Button label="Open Social Link directory" onPress={() => router.navigate('/(tabs)/social-link')} />}
    </>}
    <Meta>Tarot is for entertainment and personal reflection.</Meta>
  </Screen>;
}

export function HistoryScreen() {
  const [limit, setLimit] = useState(20);
  const history = useQuery(useCallback(() => readingHistory(limit), [limit]));
  return <Screen><ScreenTitle title="Reading history" />
    <State {...history} empty={history.data?.length === 0 ? 'Revealed cards will appear here.' : undefined} />
    {history.data?.map(reading => <Card key={reading.day}>
      <Text style={sheet.historyName}>{arcana[reading.card].name}</Text>
      <Body muted>{parseDateKey(reading.day).toLocaleDateString()}</Body>
      <Body>{reading.interpretation}</Body>
      <Button label="Read card" icon="arrow-forward-outline" onPress={() => router.push({ pathname: '/reading', params: { day: reading.day } })} />
    </Card>)}
    {history.data?.length === limit && <Button label="Load earlier readings" onPress={() => setLimit(limit + 20)} />}
  </Screen>;
}
export function ReadingScreen() {
  const width = useCardWidth();
  const reduced = useCalmMotion();
  const { day } = useLocalSearchParams<{ day: string }>();
  const query = useQuery(useCallback(() => getReading(day), [day]));
  return <Screen><ScreenTitle title="Daily reading" /><State {...query} empty={query.data === null ? 'No reading was recorded for this date.' : undefined} />
    {query.data && <Animated.View entering={!reduced ? FadeIn.duration(motion.fade).reduceMotion(ReduceMotion.System) : undefined} style={{ gap: space.lg }}>
      <Body muted>{parseDateKey(day).toLocaleDateString()}</Body>
      <CardArt card={arcana[query.data.card]} width={width} /><Interpretation reading={query.data} />
    </Animated.View>}
  </Screen>;
}
const sheet = StyleSheet.create({
  stage: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', backfaceVisibility: 'hidden' },
  glint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderColor: colour.highlight, borderWidth: 2, borderRadius: 10,
    shadowColor: colour.highlight, shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  editorial: { gap: space.md, paddingTop: space.sm },
  cardName: { fontFamily: font.ornate, color: colour.highlight, fontSize: 28 },
  historyName: { fontFamily: font.ornate, color: colour.highlight, fontSize: 19 },
  keyword: { paddingHorizontal: space.sm, paddingVertical: space.xs, color: colour.champagne, backgroundColor: colour.elevated,
    borderRadius: 4, fontSize: 12 },
});
