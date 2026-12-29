import { StyleSheet } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion } from 'react-native-reanimated';
import ActivityFeed from '../../screens/ActivityFeed';
import { colour, motion } from '../../domain/theme';

export default function ActivityScreen() {
  return (
    <Animated.View
      entering={FadeIn.duration(motion.entrance).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System)}
      style={styles.content}
    >
      <ActivityFeed />
    </Animated.View>
  );
}
const styles = StyleSheet.create({ content: { flex: 1, backgroundColor: colour.background } });
