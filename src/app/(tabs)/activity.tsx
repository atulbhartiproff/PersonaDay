import { View, StyleSheet } from "react-native";
import Animated, {
  FadeIn,
  Easing,
} from "react-native-reanimated";

export default function ActivityScreen() {
  return (
    <View style={styles.container}>
      <Animated.View
        entering={FadeIn
          .duration(400)
          .easing(Easing.out(Easing.cubic))}
        style={styles.content}
      >
        {/* Future activity dashboard */}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#181925",
  },
  content: {
    flex: 1,
  },
});
