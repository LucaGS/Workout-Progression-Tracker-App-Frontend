import React, { forwardRef } from 'react';
import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { palette, fonts, spacing, radius, typography } from '../theme';

// Buttons ------------------------------------------------------------------

export const Button = ({ label, onPress, variant = 'primary', disabled, style, accessibilityHint }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => [
      styles.button,
      styles[`button_${variant}`],
      pressed && styles.buttonPressed,
      disabled && styles.buttonDisabled,
      style,
    ]}
  >
    <Text style={[styles.buttonLabel, styles[`buttonLabel_${variant}`]]}>{label}</Text>
  </Pressable>
);

// Small text-only action, used in headers and rows.
export const TextAction = ({ label, onPress, tone = 'default', accessibilityLabel }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel || label}
    hitSlop={10}
    style={({ pressed }) => [styles.textAction, pressed && { opacity: 0.5 }]}
  >
    <Text style={[styles.textActionLabel, tone === 'danger' && { color: palette.danger }, tone === 'muted' && { color: palette.slate }]}>{label}</Text>
  </Pressable>
);

// Inputs -------------------------------------------------------------------

export const Field = forwardRef(({ label, style, inputStyle, ...props }, ref) => (
  <View style={[styles.field, style]}>
    {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
    <TextInput
      ref={ref}
      placeholderTextColor="#8C949A"
      style={[styles.input, inputStyle]}
      accessibilityLabel={label || props.placeholder}
      {...props}
    />
  </View>
));

// Feedback -----------------------------------------------------------------

export const Notice = ({ tone = 'ok', children }) =>
  children ? (
    <View style={[styles.notice, tone === 'error' && styles.noticeError]} accessibilityLiveRegion="polite">
      <Text style={[styles.noticeText, tone === 'error' && { color: palette.danger }]}>{children}</Text>
    </View>
  ) : null;

// Structure ----------------------------------------------------------------

export const ScreenTitle = ({ title, subtitle, accent, right }) => (
  <View style={styles.titleRow}>
    <View style={{ flex: 1, flexDirection: 'row', gap: spacing.sm }}>
      {accent ? <View style={[styles.titleAccent, { backgroundColor: accent }]} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={typography.display} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? <Text style={[typography.muted, { marginTop: 4 }]}>{subtitle}</Text> : null}
      </View>
    </View>
    {right}
  </View>
);

export const SectionLabel = ({ children, right }) => (
  <View style={styles.sectionRow}>
    <Text style={typography.heading} accessibilityRole="header">
      {children}
    </Text>
    {right}
  </View>
);

// Rows of one list share a single sheet: hairlines between rows, outer
// corners only on the first and last row.
export const sheetRow = (index, length) => [
  styles.sheetRow,
  index === 0 ? styles.sheetRowFirst : styles.sheetRowDivider,
  index === length - 1 && styles.sheetRowLast,
];

// A plate seen edge-on: the colour stripe that marks a plan.
export const PlateEdge = ({ color, height = 44 }) => (
  <View style={[styles.plateEdge, { backgroundColor: color, height }]}>
    <View style={styles.plateEdgeGroove} />
  </View>
);

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button_primary: { backgroundColor: palette.iron },
  button_secondary: { backgroundColor: palette.paper, borderWidth: 1.5, borderColor: palette.iron },
  button_quiet: { backgroundColor: 'transparent' },
  button_danger: { backgroundColor: palette.paper, borderWidth: 1.5, borderColor: palette.danger },
  buttonPressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  buttonDisabled: { opacity: 0.45 },
  buttonLabel: { fontFamily: fonts.bodyBold, fontSize: 17, letterSpacing: 0.2 },
  buttonLabel_primary: { color: palette.paper },
  buttonLabel_secondary: { color: palette.iron },
  buttonLabel_quiet: { color: palette.iron },
  buttonLabel_danger: { color: palette.danger },

  textAction: { paddingVertical: 6, paddingHorizontal: 4 },
  textActionLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: palette.iron,
    textDecorationLine: 'underline',
    textDecorationColor: palette.ruleStrong,
  },

  field: { gap: 6 },
  fieldLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: palette.slate },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: palette.rule,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    backgroundColor: palette.paper,
    fontFamily: fonts.body,
    fontSize: 17,
    color: palette.iron,
  },

  notice: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: palette.ok,
    backgroundColor: palette.paper,
    borderRadius: radius.sm,
    marginBottom: spacing.md,
  },
  noticeError: { borderLeftColor: palette.danger },
  noticeText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22, color: palette.ok },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  titleAccent: { width: 8, borderRadius: 2 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },

  sheetRow: {
    backgroundColor: palette.paper,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: palette.rule,
  },
  sheetRowFirst: { borderTopWidth: 1.5, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  sheetRowLast: { borderBottomWidth: 1.5, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  sheetRowDivider: { borderTopWidth: 1 },

  plateEdge: { width: 10, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  plateEdgeGroove: { width: 2, height: '60%', borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.35)' },
});
