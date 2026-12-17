import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './ui';
import { palette, plates, spacing, typography } from '../theme';

// A loaded barbell, drawn from the four plate colours. Heaviest plates sit
// closest to the collar, like on a real bar.
export const Barbell = () => {
  const side = [...plates].reverse(); // 10, 15, 20, 25 from outside in
  const heights = [70, 96, 122, 148];
  const renderSide = (mirror) =>
    (mirror ? [...side].reverse() : side).map((p, i) => {
      const h = heights[mirror ? side.length - 1 - i : i];
      return <View key={`${mirror}-${p.name}`} style={[styles.plate, { height: h, backgroundColor: p.color }]} />;
    });
  return (
    <View style={styles.barbell} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.sleeveEnd} />
      {renderSide(false)}
      <View style={styles.collar} />
      <View style={styles.shaft} />
      <View style={styles.collar} />
      {renderSide(true)}
      <View style={styles.sleeveEnd} />
    </View>
  );
};

const IntroLayout = ({ title, text, actionLabel, onAction, secondaryLabel, onSecondary }) => (
  <SafeAreaView style={styles.screen}>
    <View style={styles.art}>
      <Barbell />
    </View>
    <View style={styles.copy}>
      <Text style={[typography.display, styles.title]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[typography.body, styles.text]}>{text}</Text>
    </View>
    <View style={styles.actions}>
      <Button label={actionLabel} onPress={onAction} />
      {secondaryLabel ? <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} /> : null}
    </View>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.chalk,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  art: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  barbell: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  plate: { width: 14, borderRadius: 3 },
  collar: { width: 8, height: 26, borderRadius: 2, backgroundColor: palette.iron },
  shaft: { width: 72, height: 8, backgroundColor: palette.slate },
  sleeveEnd: { width: 18, height: 14, borderRadius: 2, backgroundColor: palette.slate },
  copy: { gap: spacing.sm, marginBottom: spacing.xl },
  title: { fontSize: 48, lineHeight: 50 },
  text: { color: palette.slate, maxWidth: 360 },
  actions: { gap: spacing.sm },
});

export default IntroLayout;
