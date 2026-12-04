import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import {
  getDayDifference,
  normalizeDate,
  getDateKey,
} from "../utils/calendar";

import {
  getLastVisitedDate,
  saveLastVisitedDate,
} from "../utils/calendarStorage";

interface DayTransition {
  initialDate: Date;
  targetDate: Date;
  daysPassed: number;
  key: string;
}

export function useDayTransition() {
  const [transition, setTransition] =
    useState<DayTransition | null>(null);

  const checking = useRef(false);
  const animating = useRef(false);
  const currentDate = useRef<string | null>(null);

  const checkDate = useCallback(async () => {
    if (checking.current || animating.current) return;

    checking.current = true;

    try {
      const today = normalizeDate(new Date());
      const todayKey = getDateKey(today);

      if (currentDate.current === todayKey) return;

      const lastVisited = await getLastVisitedDate();

      const daysPassed = lastVisited
        ? getDayDifference(lastVisited, today)
        : 0;

      const initialDate =
        lastVisited && daysPassed > 0
          ? lastVisited
          : today;

      animating.current = daysPassed > 0;
      currentDate.current = todayKey;

      setTransition({
        initialDate,
        targetDate: today,
        daysPassed: Math.max(0, daysPassed),
        key: todayKey,
      });

      // First launch or no forward transition needed.
      if (daysPassed <= 0) {
        await saveLastVisitedDate(today);
      }
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    // Check on initial launch.
    void checkDate();

    // Check when returning from the background.
    const subscription = AppState.addEventListener(
      "change",
      (nextState) => {
        if (nextState === "active") {
          void checkDate();
        }
      }
    );

    return () => subscription.remove();
  }, [checkDate]);

  const completeTransition = useCallback(
    async (date: Date) => {
      await saveLastVisitedDate(date);

      animating.current = false;

      // Handle midnight passing during the animation.
      void checkDate();
    },
    [checkDate]
  );

  return {
    transition,
    completeTransition,
    loading: transition === null,
  };
}
