import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, View, StyleSheet } from 'react-native';
import { palette, radius, spacing } from '../theme';

const SkeletonList = ({ rows = 4, height = 18 }) => {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(shimmer, { toValue: 1, duration: 800, useNativeDriver: true }),
            Animated.timing(shimmer, { toValue: 0, duration: 800, useNativeDriver: true }),
          ]),
        );
        loop.start();
      });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [shimmer]);

  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });

  return (
    <View style={{ gap: spacing.sm }} accessibilityLabel="Wird geladen" accessible>
      {Array.from({ length: rows }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.row, { height, opacity }]} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    backgroundColor: palette.rule,
    borderRadius: radius.md,
  },
});

export default SkeletonList;
