
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  View,
  StyleSheet,
  Pressable,
  Text,
} from "react-native";

import Svg, {
  G,
  Rect,
  Line,
  Circle,
} from "react-native-svg";

import Animated, {
  Easing,
  useSharedValue,
  useAnimatedProps,
  useAnimatedReaction,
  withTiming,
  cancelAnimation,
} from "react-native-reanimated";

import { scheduleOnRN } from "react-native-worklets";

import * as Haptics from "expo-haptics";

import DateRibbon from "./DateRibbon";
import DateNode from "./DateNode";
import { CALENDAR } from "./constants";

import {
  addDays,
  getCalendarDay,
  getDayDifference,
  normalizeDate,
} from "../../utils/calendar";

const AnimatedGroup = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface PersonaCalendarProps {
  initialDate?: Date;
  targetDate?: Date;
  debug?: boolean;
  onComplete?: (date: Date) => void | Promise<void>;
}

export default function PersonaCalendar({
  initialDate,
  targetDate,
  debug = false,
  onComplete,
}: PersonaCalendarProps) {

  // --------------------------------------------------
  // Calendar state
  // --------------------------------------------------

  const [baseDate] = useState(() =>
    normalizeDate(initialDate ?? new Date())
  );

  // Final settled date.
  const [activeIndex, setActiveIndex] = useState(0);

  // Date currently passing through the center.
  const [displayIndex, setDisplayIndex] = useState(0);

  const [animating, setAnimating] = useState(false);

  const busy = useRef(false);
  const started = useRef(false);
  const mounted = useRef(true);

  // --------------------------------------------------
  // Animation shared values
  // --------------------------------------------------

  const progress = useSharedValue(0);
  const pulse = useSharedValue(1);

  const targetIndex = targetDate
    ? getDayDifference(baseDate, targetDate)
    : 0;

  const {
    WIDTH,
    HEIGHT,
    CENTER_X,
    CENTER_Y,
    STEP_X,
    STEP_Y,
    COLORS,
    DURATION,
  } = CALENDAR;

  // --------------------------------------------------
  // Update the displayed date during animation
  // --------------------------------------------------

  useAnimatedReaction(
    () => Math.round(progress.value),
    (current, previous) => {
      if (current !== previous) {
        scheduleOnRN(setDisplayIndex, current);
      }
    }
  );

  // The ribbon now updates for every passing date,
  // rather than waiting for the animation to finish.

  const activeDay = useMemo(
    () => getCalendarDay(addDays(baseDate, displayIndex)),
    [baseDate, displayIndex]
  );

  // --------------------------------------------------
  // Generate calendar dates
  // --------------------------------------------------

  const dates = useMemo(() => {
    const start = Math.min(activeIndex, targetIndex) - 8;
    const end = Math.max(activeIndex, targetIndex) + 8;

    return Array.from(
      { length: end - start + 1 },
      (_, i) => {
        const index = start + i;

        return {
          index,
          day: getCalendarDay(addDays(baseDate, index)),
        };
      }
    );
  }, [baseDate, activeIndex, targetIndex]);

  // --------------------------------------------------
  // Diagonal timeline animation
  // --------------------------------------------------

  const timelineProps = useAnimatedProps(() => {
    const x = -progress.value * STEP_X;
    const y = -progress.value * STEP_Y;

    return {
      transform: [
        { translateX: x },
        { translateY: y },
      ],
    };
  });

  // --------------------------------------------------
  // Splash animation
  // --------------------------------------------------

  const splashProps = useAnimatedProps(() => {
    const t = pulse.value;

    return {
      r: 49 * t,
      opacity: 0.65 * (1 - t),
    };
  });

  const pulseProps = useAnimatedProps(() => {
    const t = pulse.value;

    return {
      r: 49 * t,
      opacity: 0.95 * (1 - t),
      strokeWidth: 5 - 3 * t,
    };
  });

  const secondPulseProps = useAnimatedProps(() => {
    const t = pulse.value;

    const delayed = Math.max(
      0,
      (t - 0.25) / 0.75
    );

    return {
      r: 49 * delayed,
      opacity:
        t > 0.25
          ? 0.8 * (1 - delayed)
          : 0,
    };
  });

  // --------------------------------------------------
  // Finish the date transition
  // --------------------------------------------------

  const finishTransition = useCallback(
    (index: number, automatic: boolean) => {
      if (!mounted.current) return;

      setActiveIndex(index);
      setDisplayIndex(index);
      setAnimating(false);

      busy.current = false;

      // Reset and play the splash animation.
      pulse.value = 0;

      pulse.value = withTiming(1, {
        duration: 650,
        easing: Easing.out(Easing.cubic),
      });

      // Haptic feedback when the date settles.
      void Haptics.impactAsync(
        Haptics.ImpactFeedbackStyle.Light
      ).catch(() => {});

      // Only persist automatic transitions.
      // Manual debug navigation must not change
      // the actual last-visited date.

      if (automatic) {
        void onComplete?.(addDays(baseDate, index));
      }
    },
    [baseDate, onComplete, pulse]
  );

  // --------------------------------------------------
  // Move to a specific date
  // --------------------------------------------------

  const moveTo = useCallback(
    (index: number, automatic = false) => {
      if (busy.current || index === activeIndex) return;

      busy.current = true;
      setAnimating(true);

      // Stop any previous splash.
      cancelAnimation(pulse);
      pulse.value = 1;

      const distance = Math.abs(index - activeIndex);

      // Longer absences produce faster scrolling,
      // without making the animation excessively long.

      const duration =
        distance === 1
          ? DURATION
          : Math.min(
              DURATION + (distance - 1) * 220,
              4000
            );

      progress.value = withTiming(
        index,
        {
          duration,
          easing: Easing.inOut(Easing.cubic),
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(
              finishTransition,
              index,
              automatic
            );
          }
        }
      );
    },
    [
      activeIndex,
      DURATION,
      progress,
      pulse,
      finishTransition,
    ]
  );

  // --------------------------------------------------
  // Cleanup
  // --------------------------------------------------

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      cancelAnimation(progress);
      cancelAnimation(pulse);
    };
  }, [progress, pulse]);

  // --------------------------------------------------
  // Automatic day-passing animation
  // --------------------------------------------------

  useEffect(() => {
    if (started.current || targetIndex === 0) return;

    const timer = setTimeout(() => {
      started.current = true;

      moveTo(targetIndex, true);
    }, 350);

    return () => clearTimeout(timer);
  }, [targetIndex, moveTo]);

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <View style={styles.container}>

      <View style={styles.calendarCanvas}>

        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
        >

          {/* Layer 1: Background */}

          <Rect
            width={WIDTH}
            height={HEIGHT}
            fill={COLORS.background}
          />

          {/* Layer 2: Stationary ribbon */}

          <DateRibbon day={activeDay} />

          {/* Layer 3: Splash animation */}

          <AnimatedCircle
            cx={CENTER_X}
            cy={CENTER_Y}
            fill={COLORS.ripple}
            animatedProps={splashProps}
          />

          <AnimatedCircle
            cx={CENTER_X}
            cy={CENTER_Y}
            fill="none"
            stroke={COLORS.yellow}
            animatedProps={pulseProps}
          />

          <AnimatedCircle
            cx={CENTER_X}
            cy={CENTER_Y}
            fill="none"
            stroke={COLORS.highlight}
            strokeWidth={3}
            animatedProps={secondPulseProps}
          />

          {/* Layer 4: Diagonal timeline */}

          <Line
            x1={CENTER_X + 55 - STEP_X * 10}
            y1={CENTER_Y + 35 - STEP_Y * 10}
            x2={CENTER_X + 55 + STEP_X * 10}
            y2={CENTER_Y + 35 + STEP_Y * 10}
            stroke={COLORS.innerCircle}
            strokeWidth={2}
          />

          {/* Layer 5: Animated date nodes */}

          <AnimatedGroup animatedProps={timelineProps}>
            {dates.map(({ index, day }) => (
              <DateNode
                key={day.key}
                day={day}
                index={index}
                active={index === displayIndex}
              />
            ))}
          </AnimatedGroup>

        </Svg>

      </View>

      {/* Debug controls */}

      {debug && (
        <View style={styles.controls}>

          <Pressable
            disabled={animating}
            style={[
              styles.button,
              animating && styles.disabledButton,
            ]}
            onPress={() => moveTo(activeIndex - 1)}
          >
            <Text style={styles.buttonText}>
              Previous
            </Text>
          </Pressable>

          <Text style={styles.dateText}>
            {activeDay.day} {activeDay.monthName}
          </Text>

          <Pressable
            disabled={animating}
            style={[
              styles.button,
              animating && styles.disabledButton,
            ]}
            onPress={() => moveTo(activeIndex + 1)}
          >
            <Text style={styles.buttonText}>
              Next day
            </Text>
          </Pressable>

        </View>
      )}

    </View>
  );
}

// --------------------------------------------------
// Styles
// --------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    backgroundColor: CALENDAR.COLORS.background,
    overflow: "hidden",
  },

  calendarCanvas: {
    flex: 1,
  },

  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
  },

  button: {
    backgroundColor: CALENDAR.COLORS.ribbon,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },

  disabledButton: {
    opacity: 0.4,
  },

  buttonText: {
    color: "white",
    fontWeight: "700",
  },

  dateText: {
    color: "white",
    fontSize: 12,
    fontWeight: "700",
  },
});
