
import { useEffect, useState, useCallback } from "react";
import { View, StyleSheet, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";

// Following import for checking the calendar animation works
// import { addDays } from "../../utils/calendar";

import PersonaCalendar from "../components/calendar/PersonaCalendar";
import { useDayTransition } from "../hooks/useDayTransition";

const SAME_DAY_DURATION = 1500;
const SPLASH_DURATION = 650;

export default function HomeScreen() {
  const router = useRouter();

  const {
    transition,
    completeTransition,
    loading,
  } = useDayTransition();

  const [completedKey, setCompletedKey] = useState<string | null>(null);

  // Called when the calendar reaches today's date.
  const handleAnimationComplete = useCallback(
    async (date: Date) => {
      await completeTransition(date);

      setCompletedKey(transition?.key ?? null);
    },
    [completeTransition, transition?.key]
  );

  // Handle automatic navigation.
  useEffect(() => {
    if (loading || !transition) return;

    const hasDaysPassed = transition.daysPassed > 0;

    // Wait until the date animation finishes.
    if (hasDaysPassed && completedKey !== transition.key) {
      return;
    }

    // If dates changed, allow the splash to finish.
    // Otherwise, display the calendar for 1.5 seconds.
    const delay = hasDaysPassed
      ? SPLASH_DURATION
      : SAME_DAY_DURATION;

    const timer = setTimeout(() => {
      router.replace("/(tabs)/activity");
    }, delay);

    return () => clearTimeout(timer);
  }, [loading, transition, completedKey, router]);

  if (loading || !transition) {
    return (
      <View style={styles.container}>
        <ActivityIndicator
          size="large"
          color="#438FE9"
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <PersonaCalendar
        key={transition.key}
        initialDate={transition.initialDate}
        targetDate={transition.targetDate}
        debug={false}
        onComplete={handleAnimationComplete}
      />

      {/*||DEBUG MODE||

      <PersonaCalendar
        initialDate={addDays(new Date(), -5)}
        targetDate={new Date()}
        debug={true}
      />*/}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "#181925",
  },
});
