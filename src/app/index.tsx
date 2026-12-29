
import {
  useEffect,
  useState,
  useCallback,
} from "react";

import {
  View,
  StyleSheet,
  ActivityIndicator,
} from "react-native";

import { colour } from '../domain/theme';
import { useRouter } from "expo-router";

import PersonaCalendar from "../components/calendar/PersonaCalendar";
import WelcomeAnimation from "../components/splash/WelcomeAnimation";
import { useDayTransition } from "../hooks/useDayTransition";

const SAME_DAY_DURATION = 1500;
const SPLASH_DURATION = 650;

type SplashStage = "calendar" | "welcome";

export default function HomeScreen() {
  const router = useRouter();

  const {
    transition,
    completeTransition,
    loading,
  } = useDayTransition();

  const [stage, setStage] =
    useState<SplashStage>("calendar");

  const [completedKey, setCompletedKey] =
    useState<string | null>(null);

  // Calendar animation has finished.
  const handleAnimationComplete = useCallback(
    async (date: Date) => {
      await completeTransition(date);

      setCompletedKey(transition?.key ?? null);
    },
    [completeTransition, transition?.key]
  );

  // Welcome animation has finished.
  const handleWelcomeComplete = useCallback(() => {
    router.replace("/(tabs)/activity");
  }, [router]);

  // Determine when to switch to the welcome stage.
  useEffect(() => {
    if (loading || !transition) return;
    if (stage !== "calendar") return;

    const hasDaysPassed = transition.daysPassed > 0;

    // Wait for the calendar animation to finish.
    if (
      hasDaysPassed &&
      completedKey !== transition.key
    ) {
      return;
    }

    const delay = hasDaysPassed
      ? SPLASH_DURATION
      : SAME_DAY_DURATION;

    const timer = setTimeout(() => {
      setStage("welcome");
    }, delay);

    return () => clearTimeout(timer);
  }, [
    loading,
    transition,
    completedKey,
    stage,
  ]);

  // Loading saved calendar data.
  if (loading || !transition) {
    return (
      <View style={styles.container}>
        <ActivityIndicator
          size="large"
          color={colour.gold}
        />
      </View>
    );
  }

  // Stage 2: Persona welcome flash.
  if (stage === "welcome") {
    return (
      <WelcomeAnimation
        onComplete={handleWelcomeComplete}
      />
    );
  }

  // Stage 1: Calendar animation.
  return (
    <View style={styles.container}>
      <PersonaCalendar
        key={transition.key}
        initialDate={transition.initialDate}
        targetDate={transition.targetDate}
        debug={false}
        onComplete={handleAnimationComplete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: colour.background,
  },
});
