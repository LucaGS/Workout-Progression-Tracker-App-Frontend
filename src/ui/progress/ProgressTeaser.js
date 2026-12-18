// Dark card on top of the plan list: the latest win and the current streak,
// so progress is the first thing you see when you open the app.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, spacing, radius, fonts } from '../theme';
import { recordValue, recordsLabel, weeksLabel } from './text';

const ProgressTeaser = ({ summary, onPress }) => {
  const latest = summary.recentRecords[0];
  const freshRecord = latest && Date.now() - new Date(latest.date).getTime() < 14 * 86400000;
  let headline;
  if (freshRecord) headline = `${latest.name}: ${recordValue(latest.record, latest.kind)}`;
  else if (summary.weekStreak > 1) headline = `${weeksLabel(summary.weekStreak)} in Folge trainiert`;
  else headline = `${summary.totalWorkouts} Workouts geschafft`;

  const facts = [];
  if (summary.weekStreak > 0) facts.push(`Serie: ${weeksLabel(summary.weekStreak)}`);
  facts.push(`${recordsLabel(summary.recordsLast30)} in 30 Tagen`);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Fortschritt. ${freshRecord ? `Neuester Rekord: ${headline}. ` : `${headline}. `}${facts.join('. ')}`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.top}>
        <Text style={styles.kicker}>{freshRecord ? 'Neuer Rekord' : 'Fortschritt'}</Text>
        <Text style={styles.more}>Ansehen ›</Text>
      </View>
      <View style={styles.headlineRow}>
        {freshRecord ? <View style={styles.dot} /> : null}
        <Text style={styles.headline} numberOfLines={2}>
          {headline}
        </Text>
      </View>
      <Text style={styles.facts}>{facts.join('   ·   ')}</Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.iron,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
    marginBottom: spacing.lg,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontFamily: fonts.bodyBold, fontSize: 13, letterSpacing: 0.5, color: palette.record, textTransform: 'uppercase' },
  more: { fontFamily: fonts.bodyBold, fontSize: 14, color: palette.paper },
  headlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: palette.record },
  headline: { fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 32, color: palette.paper, flexShrink: 1 },
  facts: { fontFamily: fonts.bodyMedium, fontSize: 14, color: '#B9C0C4' },
});

export default ProgressTeaser;
