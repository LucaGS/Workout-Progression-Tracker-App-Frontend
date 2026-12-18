import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button } from './ui';
import { palette, spacing, typography } from '../theme';

const EmptyState = ({ title, description, actionLabel, onAction }) => (
  <View style={styles.container}>
    <View style={styles.bar} accessible={false}>
      <View style={[styles.plate, { height: 34 }]} />
      <View style={[styles.plate, { height: 46 }]} />
      <View style={styles.shaft} />
      <View style={[styles.plate, { height: 46 }]} />
      <View style={[styles.plate, { height: 34 }]} />
    </View>
    <Text style={styles.title}>{title}</Text>
    {description ? <Text style={styles.description}>{description}</Text> : null}
    {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={{ marginTop: spacing.sm }} /> : null}
  </View>
);

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: palette.ruleStrong,
    borderRadius: 14,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: spacing.sm, opacity: 0.35 },
  plate: { width: 8, borderRadius: 2, backgroundColor: palette.iron },
  shaft: { width: 64, height: 4, backgroundColor: palette.iron },
  title: { ...typography.heading, textAlign: 'center' },
  description: { ...typography.body, color: palette.slate, textAlign: 'center', maxWidth: 320 },
});

export default EmptyState;
