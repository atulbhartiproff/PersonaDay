import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, usePreventRemove } from 'expo-router';
import { colour, radius, space, typeSize } from '../../domain/theme';
import { errorMessage } from '../../hooks/useDiary';
import { mediaUri } from '../../services/media';
import { useState } from 'react';

export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}
export function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}
export function Title({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}
export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}
export function Card({ children, outline }: { children: ReactNode; outline?: string }) {
  return <View style={[styles.card, outline ? { borderColor: outline } : undefined]}>{children}</View>;
}
export function Button({ label, onPress, selected, danger, disabled }: {
  label: string; onPress: () => void; selected?: boolean; danger?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.button, selected && styles.selected, (pressed || disabled) && styles.dim]}>
    <Text style={[styles.buttonText, danger && { color: colour.danger }]}>{label}</Text>
  </Pressable>;
}
export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colour.secondaryText}
      selectionColor={colour.gold} keyboardAppearance="dark" style={[styles.input, props.multiline && styles.multiline, style]} />
  </View>;
}
export function Screen({ children, tab = false, scroll = true }: { children: ReactNode; tab?: boolean; scroll?: boolean }) {
  return <SafeAreaView style={styles.screen} edges={tab ? ['top', 'left', 'right'] : ['top','bottom','left','right']}>
    {scroll ? <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, tab && styles.tabBottom]}>{children}</ScrollView>
    </KeyboardAvoidingView> : children}
  </SafeAreaView>;
}
export function ScreenTitle({ title, tab = false }: { title: string; tab?: boolean }) {
  return <View style={styles.header}>
    {!tab && <Button label="‹ Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/activity')} />}
    <Title>{title}</Title>
    {tab && <Button label="Settings" onPress={() => router.push('/settings')} />}
  </View>;
}
export function State({ loading, error, retry, empty }: { loading?: boolean; error?: string; retry?: () => void; empty?: string }) {
  if (loading) return <View accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }} style={styles.field}>
    {[0, 1, 2].map(index => <View key={index} style={styles.skeleton}>
      <View style={[styles.skeletonLine, { width: '45%' }]} />
      <View style={[styles.skeletonLine, { width: '75%' }]} />
    </View>)}
  </View>;
  if (error) return <Card><Body>{error}</Body>{retry && <Button label="Try again" onPress={retry} />}</Card>;
  return empty ? <Card><Body muted>{empty}</Body></Card> : null;
}
export function Busy({ label }: { label: string }) {
  return <Row><ActivityIndicator color={colour.gold} /><Body>{label}</Body></Row>;
}
export function Avatar({ name, photo }: { name: string; photo: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return <View style={styles.avatar}>
    {photo && failed !== photo ? <Image source={mediaUri(photo)} style={styles.avatarImage} onError={() => setFailed(photo)} />
      : <Text style={styles.initials}>{name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase()}</Text>}
  </View>;
}
export function showError(error: unknown) {
  Alert.alert('PersonaDay', errorMessage(error));
}
export function confirm(title: string, message: string, action: () => void, label = 'Delete') {
  Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: label, style: 'destructive', onPress: action }]);
}
export function useUnsaved(dirty: boolean, onDiscard?: () => void, busy = false) {
  usePreventRemove(dirty || busy, ({ repeat }) => {
    if (busy) { Alert.alert('Please wait', 'Finish the current operation before leaving.'); return; }
    confirm('Discard changes?', 'Your unsaved changes will be lost.', () => {
      onDiscard?.();
      repeat();
    }, 'Discard');
  });
}
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colour.background },
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  tabBottom: { paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  title: { color: colour.text, fontSize: typeSize.title, fontWeight: '600', flexShrink: 1 },
  heading: { color: colour.champagne, fontSize: typeSize.heading, fontWeight: '600' },
  body: { color: colour.text, fontSize: typeSize.body, lineHeight: 23 },
  muted: { color: colour.secondaryText },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  card: { backgroundColor: colour.card, borderWidth: 1, borderColor: colour.border, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  button: { minHeight: 44, minWidth: 44, justifyContent: 'center', borderWidth: 1, borderColor: colour.border,
    borderRadius: radius.control, backgroundColor: colour.secondary, paddingHorizontal: space.md },
  buttonText: { color: colour.champagne, fontSize: typeSize.small, fontWeight: '600', textAlign: 'center' },
  selected: { borderColor: colour.mutedGold, backgroundColor: colour.elevated },
  dim: { opacity: 0.6 },
  field: { gap: space.xs },
  label: { color: colour.secondaryText, fontSize: typeSize.small },
  input: { minHeight: 46, backgroundColor: colour.secondary, borderColor: colour.border, borderWidth: 1,
    color: colour.text, fontSize: typeSize.body, borderRadius: radius.control, padding: space.md },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  avatar: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colour.elevated, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 44, height: 44 },
  initials: { color: colour.champagne, fontSize: typeSize.body, fontWeight: '700' },
  skeleton: { padding: space.lg, marginBottom: space.sm, gap: space.sm, borderRadius: radius.card, backgroundColor: colour.card },
  skeletonLine: { height: 14, backgroundColor: colour.elevated, borderRadius: radius.control },
});
