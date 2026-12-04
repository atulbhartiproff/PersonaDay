import React, {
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
  withTiming,
  runOnJS,
} from "react-native-reanimated";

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
  onComplete?: (date: Date) => void;
}

export default function PersonaCalendar({
  initialDate,
  targetDate,
  debug = false,
  onComplete,
}: PersonaCalendarProps) {
  const [baseDate] = useState(() =>
    normalizeDate(initialDate ?? new Date())
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [animating, setAnimating] = useState(false);

  const busy = useRef(false);
  const started = useRef(false);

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

  const activeDay = useMemo(
    () => getCalendarDay(addDays(baseDate, activeIndex)),
    [baseDate, activeIndex]
  );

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

  // Move the entire date timeline diagonally.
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
  // Expanding circle when a date locks into place.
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
      opacity: t > 0.25
        ? 0.8 * (1 - delayed)
        : 0,
    };
  });

  function finishTransition(index: number) {
    setActiveIndex(index);
    setAnimating(false);

    busy.current = false;

    // Reset the splash to the center
    pulse.value = 0;

    // Expand and fade
    pulse.value = withTiming(1, {
      duration: 650,
      easing: Easing.out(Easing.cubic),
    });

    void Haptics.impactAsync(
      Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});

    onComplete?.(addDays(baseDate, index));
  }

  function moveTo(index: number) {
    if (busy.current || index === activeIndex) return;

    busy.current = true;
    setAnimating(true);

    const distance = Math.abs(index - activeIndex);

    progress.value = withTiming(
      index,
      {
        duration: Math.min(
          DURATION * distance,
          2400
        ),
        easing: Easing.out(Easing.cubic),
      },
      (finished) => {
        if (finished) {
          runOnJS(finishTransition)(index);
        }
      }
    );
  }

  // Automatically animate to the target date on mount.
  useEffect(() => {
    if (started.current || targetIndex === 0) return;

    const timer = setTimeout(() => {
      started.current = true;
      moveTo(targetIndex);
    }, 350);

    return () => clearTimeout(timer);
  }, [targetIndex]);

  return (
    <View style={styles.container}>
      <View style={{ flex: 1 }}>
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
          fill="#64B5FF"
          animatedProps={splashProps}
        />

        <AnimatedCircle
          cx={CENTER_X}
          cy={CENTER_Y}
          fill="none"
          stroke="#A5DCFF"
          animatedProps={pulseProps}
        />

        <AnimatedCircle
          cx={CENTER_X}
          cy={CENTER_Y}
          fill="none"
          stroke="#438FE9"
          strokeWidth={3}
          animatedProps={secondPulseProps}
        />

        {/* Layer 4: Diagonal timeline */}
        <Line
          x1={CENTER_X + 55 - STEP_X * 10}
          y1={CENTER_Y + 35 - STEP_Y * 10}
          x2={CENTER_X + 55 + STEP_X * 10}
          y2={CENTER_Y + 35 + STEP_Y * 10}
          stroke="white"
          strokeWidth={2}
        />

        {/* Layer 5: Animated date nodes */}
        <AnimatedGroup animatedProps={timelineProps}>
          {dates.map(({ index, day }) => (
            <DateNode
              key={day.key}
              day={day}
              index={index}
              active={!animating && index === activeIndex}
            />
          ))}
        </AnimatedGroup>
      </Svg>
        </View>
      {debug && (
        <View style={styles.controls}>
          <Pressable
            disabled={animating}
            style={styles.button}
            onPress={() => moveTo(activeIndex - 1)}
          >
            <Text style={styles.buttonText}>Previous</Text>
          </Pressable>

          <Text style={styles.dateText}>
            {activeDay.day} {activeDay.monthName}
          </Text>

          <Pressable
            disabled={animating}
            style={styles.button}
            onPress={() => moveTo(activeIndex + 1)}
          >
            <Text style={styles.buttonText}>Next day</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    backgroundColor: CALENDAR.COLORS.background,
    overflow: "hidden",
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  button: {
    backgroundColor: "#064BA3",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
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
