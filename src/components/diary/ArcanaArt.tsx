import { memo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Arcana } from '../../domain/arcana';
import { colour, font, space } from '../../domain/theme';

// Original engravings on a common 160 × 160 plate. Each plate keeps its own silhouette and hatch marks.
const plates = [
  // The Fool: traveller stepping off a ledge.
  'M5 135h54l15 14h80M10 142h44l11 10m-41-18 6-10 6 10m28-21 20-33 13 20 11 23m-44-4 14-2 15-17m-23-7-11-24 23-11 14 19 17-13m-45 7-15 19-8-3m25-34c-5-19 22-25 24-7 1 9-9 16-17 13m-4-20 20-15 22 67m-19-55 16-6 15 13-22 9m-75 94 4-13 8-1 6 9m-11-2-6 9m75-75 4-13 4 13 11 3-11 3-4 13-4-13-11-3Z',
  // The Magician: altar, four implements and infinity.
  'M19 110h122l-8 10H26Zm14 10-5 31m99-31 5 31m-92-20h80M65 103l4-42 11-7 11 7 4 42m-16-43v44m-10-41-22 13-13-39m57 28 19 11 11 24M31 18v28m-5-24h10m39 12c-2-16 17-17 18-2 1 13-17 17-18 2Zm3-18c-12 8-22-13-11-16 9-3 19 21 28 16 9-6 1-25-17 0ZM31 98h23m53-4 18 8m-76-13v20m-8-16h16m61 40v18m-78-18v18',
  // The High Priestess: twin pillars, veil and crescent.
  'M17 38h28v8H17zm3 8h22v86H20zm-7 86h36v12H13zm102-94h28v8h-28zm3 8h22v86h-22zm-7 86h36v12h-36zM30 54v69m100-69v69M45 51q35-27 70 0M51 63q20 12 29-9 11 21 29 9m-55 57 10-46 16-14 16 14 10 46H54Zm26-51v40m-18-15h36m-30-1v17h24V93m-7-55a15 15 0 1 1-16-21q-5 17 16 21Z',
  // The Empress: pomegranate, wheat and crown.
  'M57 44l-8-21 19 9 12-16 12 16 19-9-8 21zm4 6h38m-19 18c41-30 63 26 35 51-16 14-54 14-70 0-28-25-6-81 35-51Zm-26 39q26-39 52 0-26 23-52 0Zm26-37v16m-4-13h8m-9 26h10m-13 9h16m-13 9h10M31 143 18 89m0 25 11 4m-15-16 11 3m-11 22 11 2m104 14 13-54m0 25-11 4m15-16-11 3m11 22-11 2',
  // The Emperor: ram throne and sceptre.
  'M38 150V54l13-8h58l13 8v96m-76-9h68m-62-9h56M45 55C4 57 13 18 36 22c18 3 17 23-2 24-12 0-12-11-4-12m85 21c41 2 32-37 9-33-18 3-17 23 2 24 12 0 12-11 4-12M65 58V33l10 9 5-21 5 21 10-9v25zM59 125l5-44 16-12 16 12 9 44m-25-51v48m-17-24-14 12m47-16 18-7m0-23v62m-8-62h16m-8-8v16M54 151h52',
  // The Hierophant: triple crown and crossed keys.
  'M66 55 62 43h36l-4 12Zm0-16 3-11h22l3 11zm8-15 6-12 6 12m-9-15h6m-3-6v12m-11 46h22l14 22 4 28H51l4-28Zm11 6v41m-15-28-13 12m42-12 16 13m-65 40 60-23m-10 3 4 11m-10-8 4 11M55 110l60 23m-10-4-4 11m-2-14-4 11M30 135a7 7 0 1 0 14-2 7 7 0 1 0-14 2m86-2a7 7 0 1 0 14 2 7 7 0 1 0-14-2M45 151h70',
  // The Lovers: paired profiles beneath a winged heart.
  'M80 78c-45-54-51-6-18 3l18 16 18-16c33-9 27-57-18-3ZM80 63V35M73 49 51 30 26 27l13 12-18 1 24 17 22 3m20-11 22-19 25-3-13 12 18 1-24 17-22 3M22 137c0-22 7-38 24-39 8 0 13 9 10 15l9 7-10 4-2 13m85 0c0-22-7-38-24-39-8 0-13 9-10 15l-9 7 10 4 2 13m-68 12h82m-48-14 7-8 7 8-7 8Z',
  // The Chariot: crowned canopy, wheel and two horses.
  'M24 36h112L80 12Zm8 7v53m96-53v53M44 47h72v35H44zm7 6h58M50 88h60l13 31H37Zm22 10h16l8 14H64zm-41 29a13 13 0 1 0 26 0 13 13 0 1 0-26 0m72 0a13 13 0 1 0 26 0 13 13 0 1 0-26 0m-56 0h50m-51-10v20m70-20v20M9 92l10-15 6 3 7 13-10 20H10l-4-13 8 1m137-9-10-15-6 3-7 13 10 20h12l4-13-8 1M65 147h30',
  // Strength: a lion, an open hand and infinity.
  'M52 119q-8-27 11-42l13 4 12-29 13 13 12-1 16 15-17 11 18 4-16 12-16-3-2 20-22 13-21-17Zm46-46h8m-11 14 14 1m-9 18 13-4m-28-34-3-15-15 8m-8 33-12-7-9 9-14-4-7-17 9-18 10 5 1 16 8 1 16-7m-34-4 1 9m4-10 2 10m31 37 13 7m-18-16 15 8m49 28H40m40-119c-16-24-31 10-12 7 11-1 15-24 26-14 12 12-6 24-14 7Z',
  // The Hermit: a cloaked figure and a lantern.
  'M26 141h104M43 137l12-62 10-26 23-22 14 25-4 21 10 63Zm18-77c1-12 14-22 24-22 13 6 13 20 7 30l-14-3-7-10m-8 22 16 12 19-12 22 4m-77 53 15-43m1 45 8-35m5 36 3-32m30-73-8 113m18-69v12m-12 1h24l-3 19h-18zm2 23h20m-9-19 4 5-4 7-4-7Zm-27-80 3-8 3 8 8 3-8 3-3 8-3-8-8-3Z',
  // Wheel of Fortune: astrolabe with spokes, ticks and orbital stars.
  'M80 31a49 49 0 1 0 0 98 49 49 0 1 0 0-98Zm0 8a41 41 0 1 0 0 82 41 41 0 1 0 0-82Zm0 29a12 12 0 1 0 0 24 12 12 0 1 0 0-24Zm0-29v29m0 24v29M39 80h29m24 0h29M51 51l20 20m18 18 20 20m0-58L89 71M71 89l-20 20M80 15l5 10-5 4-5-4Zm0 130 5-10-5-4-5 4ZM15 80l10-5 4 5-4 5Zm130 0-10-5-4 5 4 5ZM42 24l5 12m66 5 7-12m-80 96-7 7m87-4 8 4',
  // Justice: blade and suspended scales.
  'M80 13l5 11v77H75V24Zm0 8v78m-13 4h26m-13 0v23m-4-1h8v12h-8zm-7-56q11-12 22 0M28 52l52 7 52-7M38 54 19 90h38Zm84 0-19 36h38ZM19 90q19 25 38 0m46 0q19 25 38 0m-102 16v6m82-6v6M65 143h30m-45 6h60',
  // The Hanged Man: reversed figure in a living arch.
  'M31 146V28q48 12 98 0v118m-98-44 10-13m88 13-10-13M21 146h21m76 0h21M79 34v18l-12 12 12 18 24-11 11-20-9-7-17 15-7-8m-2 31-12 21 12 19 15-19-15-21m-12 21-12 15 10 8 14-4m15-19 12 15-10 8-17-4m0 0a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm0-6a16 16 0 1 0 0 32 16 16 0 1 0 0-32ZM38 48l10-6m76 6-10-6',
  // Death: skull and growing rose.
  'M26 128 56 42c19-37 74-37 84-10-30-11-61 2-75 32m-7-23L31 130m37-13V98c-35-7-36-61 3-69 29-6 56 14 56 41 0 13-8 25-21 29v18H68Zm7-33a10 10 0 1 0 0-20 10 10 0 1 0 0 20m28 0a10 10 0 1 0 0-20 10 10 0 1 0 0 20m-18 8 5-7 5 7Zm-10 13h23m-19-3v12m8-12v12m8-12v12m26 29q-14-15-9-25 24 5 13 25l-4 9m-2-34 11-11 9 10-7 11Z',
  // Temperance: paired vessels and flowing water.
  'M26 37l40 15-8 21-35-13Zm-3 23 35 13M26 37q-24 8-8 14l7 3m38-1 5 10 9 5 9 15 8 5m-29-8 14 7 6 12m-8-31 11 4 11 12m-2 4h34l12 20-9 27H98l-10-27Zm7 6h19m10 6q26-8 18 15-3 6-10 5m-37-16h28m-24 8 6 13m15-13-4 13M23 147q15-11 30 0t30 0 30 0 24 0m-93-45 9-6 9 6-9 25Zm2-2 7-8 8 8m-9 19v14',
  // The Devil: horned goat and broken chains.
  'M55 63C22 47 21 18 41 15c-4 23 8 33 22 38m42 10c33-16 34-45 14-48 4 23-8 33-22 38M55 60l25-15 25 15-7 45-18 22-18-22Zm6 5 15 7-8 11m31-18-15 7 8 11M73 104l7 6 7-6m-7-56 5-10 11-2-8-8-1-11-7 6-7-6-1 11-8 8 11 2Zm-19 69-13 10-17-4-12 9 6 10 16-5 12 10 11-7m35-26 13 10 17-4 12 9-6 10-16-5-12 10-11-7',
  // The Tower: lightning splitting a crenellated tower.
  'M45 150 52 61h-9V45h13v9h12v-9h12v9h12v-9h13v16h-8l10 89ZM52 69h45m-45 10h46m-47 20h50m-51 21h54m-38 30v-19h19v19M71 91V78h12v13Zm45-82-22 38h14L86 91l48-58h-19l16-24ZM33 41l-10-14 13 3 6-14 8 14 13-4-8 15m59 53 8-9 7 15-7 13-5-12m-89-4-8 8 4 12 9-7m83 31 15-18 14 6 9-10M9 151l13-14 15 9',
  // The Star: eight-pointed star, constellation and water.
  'M80 16l8 37 32-21-21 32 37 8-37 8 21 32-32-21-8 37-8-37-32 21 21-32-37-8 37-8-21-32 32 21Zm0 31v50m-25-25h50M17 119l17 13 21-8 17 9 26-12 26 11 21-16m-125 24q15 10 30 0t30 0 30 0 30 0m-4-101 6-13 5 13 12 5-12 4-5 13-6-13-12-4Zm-120 1 4-9 4 9 9 4-9 4-4 9-4-9-9-4Z',
  // The Moon: crescent, towers, wolves and tides.
  'M102 17a41 41 0 1 0 12 66C73 88 58 48 102 17Zm-6 21 4-9 4 9 9 4-9 4-4 9-4-9-9-4Zm34 18v-9m-5 5h10M17 118V73h20v45m-23-45V61h26v12m83 45V73h20v45m-23-45V61h26v12m-96 56 8-23 11-8 7 13-6 7v11m40 0-8-23-11-8-7 13 6 7v11M15 136q17-9 34 0t34 0 34 0 26 0m-105 10q14-8 28 0t28 0 28 0',
  // The Sun: engraved disc, rays and sunflowers.
  'M80 37a39 39 0 1 0 0 78 39 39 0 1 0 0-78Zm0 7a32 32 0 1 0 0 64 32 32 0 1 0 0-64ZM62 72q7-6 13 0m10 0q7-6 13 0m-17 1-4 13h7m-15 8q11 10 22 0M80 12v19m0 91v18M16 76h19m90 0h19M35 31l15 15m60 60 15 15m0-90-15 15m-60 60-15 15m26-107 4 18m28 88 5 17m-82-41 21-6m85-29 18-6m-124 0 21 6m85 29 18 6M98 14l-5 18m-28 88-4 17M44 145h72',
  // Judgement: trumpet, banner, wings and rising hands.
  'M30 57 89 47l34-23v64L89 64l-59-2Zm60-5v9m31-31v52m9-43 18-11m-18 33h22m-22 12 18 14M49 61l5 27h19l-6-25m2 33h9m-4-5v13M29 43l-17-6 14-7 24 3 20 10m-22-9-3-11 20 5 19 15m-46 18v31l-15-7-13 7V61m17 9v11m-6-6h12m9 69 6-26 13-13 4 11-11 16 3 12m46 0-6-26-13-13-4 11 11 16-3 12m-51 6h70',
  // The World: orbital wreath, leaf etching and compass corners.
  'M80 24c-60 0-60 108 0 108s60-108 0-108Zm0 6c-48 0-48 96 0 96s48-96 0-96Zm0 8c-15 12-22 24-22 40 0 20 10 33 22 40 12-7 22-20 22-40 0-16-7-28-22-40Zm-22 40h44m-40-22q18 12 36 0m-36 45q18-12 36 0m-18-63v80M43 44l-10-8m3 21-15-3m12 16-15 3m16 15-15 5m20 10-11 11m89-70 10-8m-3 21 15-3m-12 16 15 3m-16 15 15 5m-20 10 11 11M80 12l4 6-4 6-4-6Zm0 120 4 6-4 6-4-6Z',
] as const;

const back = 'M80 15c6 32 11 46 22 56 10 11 21 17 39 19-18 2-29 8-39 19-11 10-16 24-22 56-6-32-11-46-22-56-10-11-21-17-39-19 18-2 29-8 39-19 11-10 16-24 22-56Zm0 32c8 25 17 34 41 43-24 9-33 18-41 43-8-25-17-34-41-43 24-9 33-18 41-43Zm0 28v30m-15-15h30M48 29l5 4-5 4-5-4Zm64 0 5 4-5 4-5-4Zm-64 117 5 4-5 4-5-4Zm64 0 5 4-5 4-5-4Z';
const star = 'M0-5 1-1 5 0 1 1 0 5-1 1-5 0-1-1Z';
const corners = [[17, 17], [203, 17], [17, 306], [203, 306], [28, 76], [192, 76], [28, 248], [192, 248]];

export function useCardWidth() {
  const { width } = useWindowDimensions();
  return Math.min(220, width - space.section * 2);
}

export const CardArt = memo(function CardArt({ card, width }: { card?: Arcana; width: number }) {
  return <View style={[styles.frame, { width }]} accessible accessibilityLabel={card ? `Card ${card.numeral}, ${card.name}` : 'Face-down tarot card'}>
    <Svg width="100%" height="100%" viewBox="0 0 220 324" style={StyleSheet.absoluteFill}>
      <Rect x={1} y={1} width={218} height={322} rx={12} fill={colour.secondary} stroke={colour.shadowGold} strokeWidth={2} />
      <Rect x={5} y={5} width={210} height={314} rx={9} fill="none" stroke={colour.antique} />
      <Rect x={11} y={11} width={198} height={302} rx={7} fill="none" stroke={colour.shadowGold} />
      <Path d="M11 43V22L22 11h33m154 32V22l-11-11h-33M11 281v21l11 11h33m154-32v21l-11 11h-33" fill="none" stroke={colour.highlight} strokeWidth={1.2} />
      <Path d="M39 56h35l11-9h50l11 9h35M39 268h38l9 9h48l9-9h38M25 116v92m170-92v92" fill="none" stroke={colour.shadowGold} />
      {corners.map(([x, y]) => <Path key={`${x}-${y}`} d={star} transform={`translate(${x} ${y})`} fill={colour.highlight} />)}
      <G transform={card ? 'translate(30 79)' : 'translate(30 68)'} strokeLinejoin="round" strokeLinecap="round">
        {!card && <>
          <Ellipse cx={80} cy={90} rx={56} ry={78} stroke={colour.shadowGold} strokeDasharray="1 4" fill="none" />
          <Ellipse cx={80} cy={90} rx={67} ry={53} stroke={colour.shadowGold} fill="none" />
          <Circle cx={80} cy={90} r={22} stroke={colour.shadowGold} strokeWidth={0.7} fill="none" />
        </>}
        <Path d={card ? plates[card.id] : back} fill="none" stroke={colour.shadowGold} strokeWidth={4} opacity={0.48} />
        <Path d={card ? plates[card.id] : back} fill="none" stroke={colour.highlight} strokeWidth={1.15} />
      </G>
    </Svg>
    <Text style={[styles.numeral, { top: width * 0.11 }]}>{card?.numeral ?? '✦'}</Text>
    <Text style={[styles.name, { bottom: width * 0.15, fontSize: Math.min(16, width / 13.75) }]}>
      {card?.name ?? 'Major Arcana'}
    </Text>
  </View>;
});

const styles = StyleSheet.create({
  frame: { alignSelf: 'center', aspectRatio: 220 / 324, justifyContent: 'center' },
  numeral: { position: 'absolute', alignSelf: 'center', fontFamily: font.heading, color: colour.highlight, fontSize: 18 },
  name: { position: 'absolute', left: 12, right: 12, textAlign: 'center', fontFamily: font.ornate, color: colour.champagne },
});
