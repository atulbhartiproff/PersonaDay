import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, usePreventRemove } from 'expo-router';
import { colour, font, motion, radius, space, typeSize } from '../../domain/theme';
import { errorMessage } from '../../hooks/useDiary';
import { mediaUri } from '../../services/media';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOut, LinearTransition, ReduceMotion, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAppearance, useCalmMotion } from '../../hooks/useAppearance';
import Svg, { Path } from 'react-native-svg';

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
  return <View style={[styles.card, outline ? { borderLeftColor: outline === '#09090B' ? colour.mutedText : outline, borderLeftWidth: 2 } : undefined]}>{children}</View>;
}
type IconName = keyof typeof Ionicons.glyphMap;
export function Glyph({ name, size = 18, tint = colour.gold }: { name: IconName; size?: number; tint?: string }) {
  return <Ionicons name={name} size={size} color={tint} accessible={false} />;
}

export function Button({ label, onPress, selected, danger, disabled, icon, iconOnly, primary, accent, tactile }: {
  label: string; onPress: () => void; selected?: boolean; danger?: boolean; disabled?: boolean;
  icon?: IconName; iconOnly?: boolean; primary?: boolean; accent?: string; tactile?: boolean;
}) {
  const reduced = useCalmMotion();
  const progress = useSharedValue(0);
  const feedback = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(progress.get(), [0, 1], [1, 0.95]) }] }));
  function press(down: boolean) {
    if (!reduced) progress.set(tactile ? withSpring(down ? 1 : 0, { damping: 17, stiffness: 260 })
      : withTiming(down ? 1 : 0, { duration: motion.press }));
  }
  const ink = danger ? colour.danger : primary ? colour.background : accent ?? colour.champagne;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled}
    onPressIn={() => press(true)} onPressOut={() => press(false)} onPress={() => {
      if (tactile) void Haptics.selectionAsync().catch(() => undefined);
      onPress();
    }} style={styles.touch}>
    <Animated.View style={[styles.button, iconOnly && styles.iconButton, selected && styles.selected, selected && accent && { borderColor: accent }, primary && styles.primary, disabled && styles.dim, feedback]}>
      {!!icon && <Glyph name={icon} tint={ink} />}
      {!iconOnly && <Text style={[styles.buttonText, { color: ink }]}>{label}</Text>}
    </Animated.View>
  </Pressable>;
}
export function Field({ label, style, hideLabel, ...props }: TextInputProps & { label: string; hideLabel?: boolean }) {
  return <View style={styles.field}>
    {!hideLabel && <Text style={styles.label}>{label}</Text>}
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colour.secondaryText}
      selectionColor={colour.gold} keyboardAppearance="dark" style={[styles.input, props.multiline && styles.multiline, style]} />
  </View>;
}
export function Backdrop({ decoration = true }: { decoration?: boolean }) {
  const appearance = useAppearance();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: appearance.background }]}>
    {appearance.wallpaper && <>
      <Image source={mediaUri(appearance.wallpaper)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colour.background, opacity: appearance.dim }]} />
    </>}
    {decoration && appearance.stars && <View style={styles.constellation}>
      <Svg width={180} height={200} viewBox="0 0 180 200">
        <Path d="M20 65 65 36 113 60 156 31 M65 36 80 107 145 156 M113 60 132 104" stroke={colour.mutedGold} strokeWidth={0.6} fill="none" />
        <Path d="M20 59v12m-6-6h12M65 28v16m-8-8h16M113 55v10m-5-5h10M156 25v12m-6-6h12M80 102v10m-5-5h10M145 149v14m-7-7h14M132 100v8m-4-4h8" stroke={colour.highlight} strokeWidth={0.8} />
      </Svg>
    </View>}
  </View>;
}

export function useTabPadding() {
  const { bottom } = useSafeAreaInsets();
  return { paddingBottom: 100 + bottom };
}

export function Screen({ children, tab = false, scroll = true, fixed, enter = false }: { children: ReactNode; tab?: boolean; scroll?: boolean; fixed?: ReactNode; enter?: boolean }) {
  const tabPadding = useTabPadding();
  const reduced = useCalmMotion();
  return <View style={styles.screen}>
    <Backdrop />
    <SafeAreaView style={styles.flex} edges={tab ? ['top', 'left', 'right'] : ['top','bottom','left','right']}>
      <Animated.View style={styles.flex} entering={enter && !reduced ? entrance(0) : undefined}>
      {fixed && <View style={styles.fixed}>{fixed}</View>}
      {scroll ? <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, tab && tabPadding]}>{children}</ScrollView>
      </KeyboardAvoidingView> : children}
      </Animated.View>
    </SafeAreaView>
  </View>;
}

export function ScreenTitle({ title, tab = false, subtitle, actions }: { title: string; tab?: boolean; subtitle?: string; actions?: ReactNode }) {
  return <View style={styles.header}>
    {!tab && <Button label="Back" icon="chevron-back" iconOnly onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/activity')} />}
    <View style={styles.titleArea}>
      {tab || title === 'Settings' ? <Title>{title}</Title> : <Heading>{title}</Heading>}
      {subtitle && <Meta>{subtitle}</Meta>}
    </View>
    {actions}
    {tab && <Button label="Settings" icon="settings-outline" iconOnly onPress={() => router.push('/settings')} />}
  </View>;
}

export function Meta({ children }: { children: ReactNode }) {
  return <Text style={styles.meta}>{children}</Text>;
}

export function Search({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (text: string) => void; placeholder: string;
}) {
  return <View style={styles.search}>
    <Glyph name="search-outline" tint={colour.mutedText} />
    <TextInput value={value} onChangeText={onChange} accessibilityLabel={label} placeholder={placeholder}
      placeholderTextColor={colour.mutedText} keyboardAppearance="dark" autoCorrect={false} style={styles.searchInput} />
    {!!value && <Button label="Clear search" icon="close-circle-outline" iconOnly onPress={() => onChange('')} />}
  </View>;
}

export function Rule({ label }: { label?: string }) {
  return <View style={styles.rule}>
    <View style={styles.ruleLine} /><Text style={styles.ruleText}>{label ?? '✦'}</Text><View style={styles.ruleLine} />
  </View>;
}

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const reduced = useCalmMotion();
  const { background } = useAppearance();
  return <Modal visible presentationStyle="pageSheet" animationType={reduced ? 'none' : 'slide'} onRequestClose={close}>
    <SafeAreaView style={[styles.flex, { backgroundColor: background }]}>
      <View style={styles.sheetHeader}><Heading>{title}</Heading><Button icon="close" label="Close" iconOnly onPress={close} /></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

function entrance(index: number) {
  return FadeInDown.duration(motion.screen).withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] })
    .delay(Math.min(index, 5) * motion.stagger).reduceMotion(ReduceMotion.System);
}

export function Arrive({ index = 0, children, remember, id }: {
  index?: number; children: ReactNode; remember?: Set<string>; id?: string;
}) {
  const reduced = useCalmMotion();
  const [first] = useState(() => !id || !remember?.has(id));
  useEffect(() => { if (id && index < 6) remember?.add(id); }, [id, index, remember]);
  return <Animated.View entering={!reduced && first && index < 6 ? entrance(index) : undefined}
    exiting={!reduced && !remember ? FadeOut.duration(motion.fade) : undefined}
    layout={!reduced && !remember ? LinearTransition.duration(motion.fade) : undefined}>{children}</Animated.View>;
}

export function Pulse({ children }: { children: ReactNode }) {
  const reduced = useCalmMotion();
  const amount = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    amount.set(withRepeat(withTiming(0.55, { duration: 850 }), -1, true));
    return () => { cancelAnimation(amount); amount.set(1); };
  }, [reduced, amount]);
  const style = useAnimatedStyle(() => ({ opacity: amount.get() }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export function State({ loading, error, retry, empty }: { loading?: boolean; error?: string; retry?: () => void; empty?: string }) {
  if (loading) return <Pulse><View accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }} style={styles.field}>
    {[0, 1, 2].map(index => <View key={index} style={styles.skeleton}>
      <View style={[styles.skeletonLine, { width: '45%' }]} />
      <View style={[styles.skeletonLine, { width: '75%' }]} />
    </View>)}
  </View></Pulse>;
  if (error) return <Card><Body>{error}</Body>{retry && <Button label="Try again" onPress={retry} />}</Card>;
  return empty ? <View style={styles.empty}><Glyph name="sparkles-outline" tint={colour.antique} /><Meta>{empty}</Meta></View> : null;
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
  content: { paddingHorizontal: space.screen, paddingTop: space.md, paddingBottom: space.xl, gap: space.lg },
  fixed: { paddingHorizontal: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colour.border },
  titleArea: { flex: 1, minWidth: 0 },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  title: { color: colour.highlight, fontFamily: font.display, fontSize: typeSize.title,
    textShadowColor: colour.shadowGold, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  heading: { color: colour.champagne, fontFamily: font.heading, fontSize: typeSize.heading },
  body: { color: colour.text, fontFamily: font.reading, fontSize: 22, lineHeight: 27 },
  muted: { color: colour.secondaryText, fontFamily: undefined, fontSize: 14, lineHeight: 20 },
  meta: { color: colour.secondaryText, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  card: { backgroundColor: colour.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colour.border, borderTopColor: colour.shadowGold,
    borderRadius: radius.card, padding: space.md + 2, gap: space.sm },
  touch: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  button: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colour.border, borderRadius: radius.control,
    backgroundColor: colour.secondary, paddingHorizontal: space.sm },
  iconButton: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 },
  primary: { backgroundColor: colour.gold, borderWidth: 1, borderTopColor: colour.highlight, borderBottomColor: colour.shadowGold, borderRadius: radius.pill },
  buttonText: { fontSize: typeSize.small, fontWeight: '600', textAlign: 'center' },
  selected: { borderColor: colour.antique, backgroundColor: colour.elevated },
  dim: { opacity: 0.48 },
  field: { gap: space.xs },
  label: { color: colour.secondaryText, fontSize: typeSize.small },
  input: { minHeight: 44, backgroundColor: colour.secondary, borderBottomColor: colour.shadowGold, borderBottomWidth: StyleSheet.hairlineWidth,
    color: colour.text, fontSize: typeSize.body, borderRadius: radius.control, padding: space.md },
  multiline: { minHeight: 116, textAlignVertical: 'top' },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: space.xs,
    minHeight: 44, borderRadius: radius.control, borderWidth: StyleSheet.hairlineWidth, borderColor: colour.border, backgroundColor: colour.secondary },
  searchInput: { flex: 1, color: colour.text, fontSize: 15, minHeight: 44, paddingVertical: 3 },
  avatar: { width: 42, height: 42, borderRadius: radius.pill, backgroundColor: colour.elevated, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 42, height: 42 },
  initials: { color: colour.champagne, fontFamily: font.heading, fontSize: 17 },
  skeleton: { padding: space.md, marginBottom: space.xs, gap: space.sm, borderRadius: radius.card, backgroundColor: colour.card },
  skeletonLine: { height: 9, backgroundColor: colour.elevated, borderRadius: radius.control },
  rule: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.xs },
  ruleLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colour.shadowGold },
  ruleText: { color: colour.champagne, fontFamily: font.heading, fontSize: 12, textAlign: 'center', flexShrink: 1 },
  constellation: { position: 'absolute', top: 24, right: -12, opacity: 0.21 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.screen, paddingTop: space.sm, gap: space.sm },
  empty: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colour.border },
});
