import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { journalStats } from '../data/activities';
import { socialStats } from '../data/people';
import { Body, Button, Card, Heading, Row, Screen, ScreenTitle, State } from '../components/diary/kit';
import { freshness, tiers } from '../domain/freshness';
import { colour, space } from '../domain/theme';
import { useLocalClock, useQuery } from '../hooks/useDiary';
import { openPerson } from './Social';

function JournalStats() {
  const local = useLocalClock();
  const query = useQuery(useCallback(() => journalStats(local.day), [local]));
  const stats = query.data;
  return <>
    <State {...query} />
    {stats && <>
      <Card><Heading>Journal entries</Heading>
        <Body>{stats.totals?.total ?? 0} total</Body><Body>{stats.totals?.week ?? 0} this week · {stats.totals?.month ?? 0} this month</Body></Card>
      <Card><Heading>Journaling streaks</Heading><Body>{stats.current} days currently · {stats.longest} days longest</Body></Card>
      {['Moods','Categories','Tags'].map(group => {
        const values = stats.popular.filter(row => row.groupName === group).slice(0, 8);
        return <Card key={group}><Heading>{group}</Heading>
          {values.length ? values.map(row => <Body key={row.name}>{row.name} · {row.count}</Body>) : <Body muted>No {group.toLowerCase()} recorded yet.</Body>}
        </Card>;
      })}
    </>}
  </>;
}

function Bar({ count, max, tint }: { count: number; max: number; tint: string }) {
  return <View style={sheet.track} accessible={false}>
    <View style={[sheet.bar, { width: `${max ? (count / max) * 100 : 0}%`, backgroundColor: tint }]} />
  </View>;
}
function SocialStats() {
  const local = useLocalClock();
  const query = useQuery(useCallback(() => socialStats(local.day), [local]));
  const data = query.data;
  const distribution = new Map<string, number>();
  data?.people.forEach(person => {
    const label = freshness(person.last, local.day).label;
    distribution.set(label, (distribution.get(label) ?? 0) + 1);
  });
  const recorded = data?.people.filter(person => person.last !== null) ?? [];
  return <>
    <State {...query} />
    {data && <>
      <Card><Heading>Active Social Links</Heading>
        <Body>{data.people.length} people</Body>
        <Body>{data.totals?.today ?? 0} recorded today · {data.totals?.week ?? 0} this week</Body>
        <Body muted>{data.totals?.manual ?? 0} manual interactions · {data.totals?.mentions ?? 0} Activity mentions</Body>
      </Card>
      <Card><Heading>Freshness</Heading>
        {[...tiers, { label: 'No interactions yet', colour: colour.mutedGold }].map(tier => {
          const count = distribution.get(tier.label) ?? 0;
          return <View key={tier.label} style={sheet.stat}><Body>{tier.label} · {count}</Body>
            <Bar max={data.people.length} count={count} tint={tier.colour === '#09090B' ? colour.mutedText : tier.colour} />
          </View>;
        })}
      </Card>
      <Card><Heading>Most recorded interactions</Heading>
        <Row>{recorded.length ? [...recorded].sort((a,b) => b.count - a.count).slice(0, 5).map(person =>
          <Button key={person.id} label={`${person.name} · ${person.count}`} onPress={() => openPerson(person.id)} />) : <Body muted>No interactions recorded yet.</Body>}</Row>
      </Card>
      <Card><Heading>Oldest recorded interactions</Heading>
        <Row>{recorded.length ? [...recorded].sort((a,b) => a.last! - b.last!).slice(0, 5).map(person =>
          <Button key={person.id} label={`${person.name} · ${new Date(person.last!).toLocaleDateString()}`} onPress={() => openPerson(person.id)} />) : <Body muted>No interactions recorded yet.</Body>}</Row>
      </Card>
      <Card><Heading>Interactions by month</Heading>
        {data.monthly.length ? [...data.monthly].reverse().map(item => <View key={item.month} style={sheet.stat}>
          <Body>{item.month} · {item.count}</Body><Bar count={item.count} max={Math.max(...data.monthly.map(value => value.count))} tint={colour.mutedGold} />
        </View>) : <Body muted>No monthly activity yet.</Body>}
      </Card>
    </>}
  </>;
}

export default function StatisticsScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  return <Screen><ScreenTitle title={kind === 'social' ? 'Social statistics' : 'Journal statistics'} />
    {kind === 'social' ? <SocialStats /> : <JournalStats />}
  </Screen>;
}
const sheet = StyleSheet.create({
  stat: { gap: space.xs, marginBottom: space.xs },
  track: { height: 6, backgroundColor: colour.border, borderRadius: 3, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 3 },
});
