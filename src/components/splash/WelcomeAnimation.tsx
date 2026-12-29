import { colour, font } from '../../domain/theme';

import { useEffect } from "react";
import {
  View,
  StyleSheet,
  useWindowDimensions,
} from "react-native";

import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSequence,
  cancelAnimation,
} from "react-native-reanimated";

import { scheduleOnRN } from "react-native-worklets";

interface WelcomeAnimationProps {
  onComplete: () => void;
}

export default function WelcomeAnimation({
  onComplete,
}: WelcomeAnimationProps) {
  const { width } = useWindowDimensions();

  // Animation values
  const ribbonX = useSharedValue(-width * 2);
  const accentX = useSharedValue(-width * 2);

  const textOpacity = useSharedValue(0);
  const textScale = useSharedValue(1.65);
  const textX = useSharedValue(35);

  const subtitleOpacity = useSharedValue(0);
  const subtitleY = useSharedValue(8);

  const screenOpacity = useSharedValue(1);

  useEffect(() => {
    const sweepEasing = Easing.out(Easing.cubic);

    // Metallic highlight ribbon.
    accentX.value = withTiming(0, {
      duration: 260,
      easing: sweepEasing,
    });

    // Main blue ribbon follows behind.
    ribbonX.value = withDelay(
      40,
      withTiming(0, {
        duration: 300,
        easing: sweepEasing,
      })
    );

    // Welcome text slams into place.
    textOpacity.value = withDelay(
      100,
      withTiming(1, {
        duration: 150,
      })
    );

    textX.value = withDelay(
      100,
      withTiming(0, {
        duration: 300,
        easing: sweepEasing,
      })
    );

    textScale.value = withDelay(
      100,
      withSequence(
        withTiming(0.95, {
          duration: 220,
          easing: sweepEasing,
        }),
        withTiming(1, {
          duration: 80,
        })
      )
    );

    // Subtitle appears underneath.
    subtitleOpacity.value = withDelay(
      250,
      withTiming(1, {
        duration: 200,
      })
    );

    subtitleY.value = withDelay(
      250,
      withTiming(0, {
        duration: 200,
        easing: sweepEasing,
      })
    );

    // Hold briefly, fade out, then navigate.
    screenOpacity.value = withDelay(
      700,
      withTiming(
        0,
        {
          duration: 400,
          easing: Easing.in(Easing.cubic),
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(onComplete);
          }
        }
      )
    );

    return () => {
      cancelAnimation(ribbonX);
      cancelAnimation(accentX);
      cancelAnimation(textOpacity);
      cancelAnimation(textScale);
      cancelAnimation(textX);
      cancelAnimation(subtitleOpacity);
      cancelAnimation(subtitleY);
      cancelAnimation(screenOpacity);
    };
  }, [
    onComplete,
    ribbonX,
    accentX,
    textOpacity,
    textScale,
    textX,
    subtitleOpacity,
    subtitleY,
    screenOpacity,
  ]);

  // Animated styles

  const screenStyle = useAnimatedStyle(() => ({
    opacity: screenOpacity.value,
  }));

  const ribbonStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: ribbonX.value },
      { rotate: "17deg" },
    ],
  }));

  const accentStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: accentX.value },
      { rotate: "17deg" },
    ],
  }));

  const welcomeStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [
      { translateX: textX.value },
      { scale: textScale.value },
    ],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [
      { translateY: subtitleY.value },
    ],
  }));

  return (
    <View style={styles.container}>
      <Animated.View
        style={[styles.stage, screenStyle]}
      >
        {/* Metallic highlight */}
        <Animated.View
          style={[
            styles.accent,
            { width: width * 1.8 },
            accentStyle,
          ]}
        />

        {/* Main diagonal ribbon */}
        <Animated.View
          style={[
            styles.ribbon,
            { width: width * 1.8 },
            ribbonStyle,
          ]}
        />

        {/* Main welcome text */}
        <Animated.Text
          numberOfLines={1}
          style={[
            styles.welcome,
            { fontSize: Math.min(width * 0.128, 85) },
            welcomeStyle,
          ]}
        >
          WELCOME
        </Animated.Text>

        {/* Subtitle */}
        <Animated.Text
          style={[
            styles.subtitle,
            subtitleStyle,
          ]}
        >
          ✧  A NEW DAY AWAITS  ✧
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colour.background,
    overflow: "hidden",
  },

  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  ribbon: {
    position: "absolute",
    height: 105,
    backgroundColor: colour.antique,
    borderTopWidth: 2,
    borderTopColor: colour.gold,
    borderBottomWidth: 1,
    borderBottomColor: colour.shadowGold,
  },

  accent: {
    position: "absolute",
    height: 125,
    backgroundColor: colour.highlight,
  },

  welcome: {
    color: colour.background,
    fontFamily: font.ornate,
    letterSpacing: -3,

    textShadowColor: colour.highlight,
    textShadowOffset: {
      width: 4,
      height: 4,
    },
    textShadowRadius: 1,
  },

  subtitle: {
    position: "absolute",
    top: "62%",
    color: colour.champagne,
    fontSize: 11,
    fontFamily: font.heading,
    letterSpacing: 4,
    textAlign: "center",
  },
});
