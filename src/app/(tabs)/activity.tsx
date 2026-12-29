import { StyleSheet } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion } from 'react-native-reanimated';
import ActivityFeed from '../../screens/ActivityFeed';
import { useCalmMotion } from '../../hooks/useAppearance';
import { motion } from '../../domain/theme';

export default function ActivityScreen() {
  const reduced = useCalmMotion();
  return (
    <Animated.View
      entering={!reduced ? FadeIn.duration(motion.entrance).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System) : undefined}
      style={styles.content}
    >
      <ActivityFeed />
    </Animated.View>
  );
}
const styles = StyleSheet.create({ content: { flex: 1 } });
