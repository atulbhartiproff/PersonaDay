import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AppearanceProvider, useAppearance, useCalmMotion } from '../hooks/useAppearance';
import { colour, font } from '../domain/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const assets = {
  [font.display]: require('../../assets/fonts/Display.ttf'),
  [font.ornate]: require('../../assets/fonts/Ornament.ttf'),
  [font.heading]: require('../../assets/fonts/Heading.ttf'),
  [font.reading]: require('../../assets/fonts/Reading.ttf'),
};

function Navigator() {
  const { background } = useAppearance();
  const reduced = useCalmMotion();
  return <>
    <StatusBar style="light" />
    <Stack screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'default', contentStyle: { backgroundColor: background } }}>
      <Stack.Screen name="index" options={{ animation: 'none', contentStyle: { backgroundColor: colour.background } }} />
      <Stack.Screen name="(tabs)" options={{ gestureEnabled: false, animation: 'none' }} />
    </Stack>
  </>;
}
export default function RootLayout() {
  const [loaded, error] = useFonts(assets);
  useEffect(() => { if (loaded || error) SplashScreen.hide(); }, [loaded, error]);
  if (!loaded && !error) return <View style={{ flex: 1, backgroundColor: colour.background }} />;
  return <AppearanceProvider><Navigator /></AppearanceProvider>;
}
