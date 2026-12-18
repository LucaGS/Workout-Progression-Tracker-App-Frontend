// Building blocks for showing progress. Charts are plain views, no chart
// library: bars read well at a glance between sets and stay accessible.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, fonts, spacing, radius, typography, plates } from '../theme';
import { formatDayShort, formatKg } from '../../utils/dates';

// Gold pill that marks a record.
export const RecordBadge = ({ label = 'Rekord', small }) => (
  <View style={[styles.badge, small && styles.badgeSmall]} accessibilityLabel={label}>
    <View style={[styles.badgeDot, small && { width: 6, height: 6 }]} />
    <Text style={[styles.badgeText, small && { fontSize: 12 }]}>{label}</Text>
  </View>
);

// Green for better, red for worse, slate for no change.
export const Delta = ({ value, unit = '', format = formatKg, style, suffix = '' }) => {
  if (value === null || value === undefined) return null;
  const n = Number(value) || 0;
  const color = n > 0 ? palette.ok : n < 0 ? palette.danger : palette.slate;
  const sign = n > 0 ? '+' : n < 0 ? '−' : '±';
  return (
    <Text style={[styles.delta, { color }, style]}>
      {sign}
      {format(Math.abs(n))}
      {unit}
      {suffix}
    </Text>
  );
};

// Bar chart over sessions. `highlight[i]` paints a bar gold (a record).
export const BarChart = ({ values, dates, highlight = [], height = 120, accessibilityLabel, formatValue = formatKg }) => {
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const floor = Math.max(0, min - (max - min) * 0.6); // keep differences visible
  return (
    <View accessible accessibilityLabel={accessibilityLabel}>
      <View style={[styles.bars, { height }]}>
        {values.map((v, i) => {
          const h = 10 + ((v - floor) / (max - floor || 1)) * (height - 28);
          const isLast = i === values.length - 1;
          const gold = highlight[i];
          return (
            <View key={`${dates[i]}-${i}`} style={styles.barCell}>
              {(isLast || (gold && values.length <= 8)) && (
                <Text style={[styles.barValue, isLast && { color: palette.iron }]} numberOfLines={1}>
                  {formatValue(v)}
                </Text>
              )}
              <View
                style={[
                  styles.bar,
                  { height: h },
                  isLast && styles.barLatest,
                  gold && styles.barRecord,
                  gold && isLast && styles.barRecordLatest,
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.barLabels}>
        <Text style={styles.barLabel}>{formatDayShort(dates[0])}</Text>
        {values.length > 1 ? <Text style={styles.barLabel}>{formatDayShort(dates[dates.length - 1])}</Text> : null}
      </View>
    </View>
  );
};

// true where a value beats every value before it (a new best).
export const newBestFlags = (values) => {
  let best = -Infinity;
  return values.map((v, i) => {
    const flag = i > 0 && v > best;
    best = Math.max(best, v);
    return flag;
  });
};

// Small inline trend for lists. Gold = new best.
export const MiniBars = ({ values, width = 72, height = 28 }) => {
  if (values.length < 2) return <View style={{ width, height }} />;
  const recent = values.slice(-8);
  const marks = newBestFlags(values).slice(-8);
  const max = Math.max(...recent, 1);
  const min = Math.min(...recent);
  const floor = Math.max(0, min - (max - min) * 0.6);
  return (
    <View style={[styles.mini, { width, height }]} accessible={false}>
      {recent.map((v, i) => (
        <View
          key={i}
          style={[
            styles.miniBar,
            { height: 4 + ((v - floor) / (max - floor || 1)) * (height - 4) },
            i === recent.length - 1 && { backgroundColor: palette.iron },
            marks[i] && { backgroundColor: palette.record },
          ]}
        />
      ))}
    </View>
  );
};

export const ProgressTrack = ({ progress, color = palette.iron, height = 8 }) => (
  <View style={[styles.track, { height, borderRadius: height / 2 }]}>
    <View style={{ width: `${Math.max(3, Math.min(1, progress) * 100)}%`, height, borderRadius: height / 2, backgroundColor: color }} />
  </View>
);

export const StatTile = ({ label, value, unit, detail, tone, style }) => (
  <View style={[styles.tile, tone === 'record' && styles.tileRecord, style]}>
    <Text style={styles.tileLabel} numberOfLines={1}>
      {label}
    </Text>
    <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
      {value}
      {unit ? <Text style={styles.tileUnit}> {unit}</Text> : null}
    </Text>
    {detail ? (
      <Text style={styles.tileDetail} numberOfLines={2}>
        {detail}
      </Text>
    ) : null}
  </View>
);

// Segmented switch for chart metrics.
export const Segments = ({ options, value, onChange }) => (
  <View style={styles.segments} accessibilityRole="tablist">
    {options.map((o) => {
      const active = o.value === value;
      return (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          style={[styles.segment, active && styles.segmentActive]}
        >
          <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((r) => live && setReduce(!!r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return reduce;
};

// Pops its children in once (scale + fade). Used for record moments.
export const PopIn = ({ children, style, delay = 0 }) => {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    Animated.spring(v, { toValue: 1, delay, friction: 5, tension: 140, useNativeDriver: true }).start();
  }, [v, delay, reduce]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  return <Animated.View style={[style, { opacity: v, transform: [{ scale }] }]}>{children}</Animated.View>;
};

// A short burst of plate-coloured chips falling down, for new records.
// Pointer events pass through; skipped with reduced motion.
const PIECES = 28;
export const PlateBurst = ({ run = true }) => {
  const reduce = useReduceMotion();
  const pieces = useRef(
    Array.from({ length: PIECES }).map((_, i) => ({
      x: Math.random(),
      drift: (Math.random() - 0.5) * 80,
      delay: Math.random() * 300,
      rotate: Math.random() * 360,
      color: [...plates.map((p) => p.color), palette.record][i % (plates.length + 1)],
      w: 8 + Math.random() * 6,
      v: new Animated.Value(0),
    })),
  ).current;
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!run || reduce || !width) return;
    Animated.parallel(
      pieces.map((p) =>
        Animated.timing(p.v, { toValue: 1, duration: 1700, delay: p.delay, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ),
    ).start();
  }, [run, reduce, width, pieces]);

  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 &&
        pieces.map((p, i) => (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              top: 0,
              left: p.x * width,
              width: p.w,
              height: p.w * 1.6,
              borderRadius: 2,
              backgroundColor: p.color,
              opacity: p.v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
              transform: [
                { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [-20, 520] }) },
                { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
                { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: [`${p.rotate}deg`, `${p.rotate + 300}deg`] }) },
              ],
            }}
          />
        ))}
    </View>
  );
};

export const Card = ({ children, style, tone }) => (
  <View style={[styles.card, tone === 'record' && styles.cardRecord, tone === 'dark' && styles.cardDark, style]}>{children}</View>
);

export const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: palette.record,
  },
  badgeSmall: { paddingHorizontal: 6, paddingVertical: 2 },
  badgeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.recordInk },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 13, color: palette.recordInk },

  delta: { fontFamily: fonts.bodyBold, fontSize: 15 },

  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barCell: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  barValue: { fontFamily: fonts.display, fontSize: 13, color: palette.slate },
  bar: { width: '100%', maxWidth: 40, borderRadius: 3, backgroundColor: palette.ruleStrong },
  barLatest: { backgroundColor: palette.iron },
  barRecord: { backgroundColor: palette.record },
  barRecordLatest: { borderWidth: 2, borderColor: palette.iron },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  barLabel: { fontFamily: fonts.body, fontSize: 12, color: palette.slate },

  mini: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  miniBar: { flex: 1, borderRadius: 1.5, backgroundColor: palette.ruleStrong },

  track: { width: '100%', backgroundColor: palette.rule, overflow: 'hidden' },

  tile: {
    flex: 1,
    minWidth: 140,
    padding: spacing.md,
    gap: 2,
    backgroundColor: palette.paper,
    borderWidth: 1.5,
    borderColor: palette.rule,
    borderRadius: radius.lg,
  },
  tileRecord: { borderColor: palette.record, backgroundColor: palette.recordSoft },
  tileLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: palette.slate },
  tileValue: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, color: palette.iron },
  tileUnit: { fontFamily: fonts.display, fontSize: 16, color: palette.slate },
  tileDetail: { ...typography.muted, fontSize: 13, lineHeight: 18 },

  segments: { flexDirection: 'row', backgroundColor: palette.rule, borderRadius: radius.md, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm + 2 },
  segmentActive: { backgroundColor: palette.paper },
  segmentText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: palette.slate },
  segmentTextActive: { fontFamily: fonts.bodyBold, color: palette.iron },

  card: {
    backgroundColor: palette.paper,
    borderWidth: 1.5,
    borderColor: palette.rule,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardRecord: { borderColor: palette.record, backgroundColor: palette.recordSoft },
  cardDark: { backgroundColor: palette.iron, borderColor: palette.iron },
});
