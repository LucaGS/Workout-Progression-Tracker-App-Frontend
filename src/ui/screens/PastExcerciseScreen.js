import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, Pressable } from 'react-native';
import { formatDayHeading, formatDayShort, formatKg } from '../../utils/dates';
import { useServices } from '../../app/useServices';
import { useRemoteChanges } from '../../sync/useRemoteChanges';
import EmptyState from '../components/EmptyState';
import SkeletonList from '../components/SkeletonList';
import { Notice, ScreenTitle, sheetRow } from '../components/ui';
import { palette, spacing, radius, typography, fonts } from '../theme';

const topWeight = (sets) => sets.reduce((max, s) => Math.max(max, Number(s.weight) || 0), 0);

// Heaviest set per session, oldest on the left. Bars are drawn with views so
// no chart library is needed.
const ProgressBars = ({ sessions }) => {
  const recent = sessions.slice(0, 10).reverse();
  const values = recent.map((s) => topWeight(s.sets));
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const floor = Math.max(0, min - (max - min) * 0.5); // keep differences visible
  const latest = values[values.length - 1];
  const first = values[0];
  const delta = latest - first;

  return (
    <View style={styles.chart}>
      <View style={styles.chartHead}>
        <View>
          <Text style={styles.bigNumber}>
            {formatKg(latest)}
            <Text style={styles.bigUnit}> kg</Text>
          </Text>
          <Text style={typography.muted}>Schwerster Satz im letzten Training</Text>
        </View>
        {recent.length > 1 && (
          <Text style={[styles.delta, { color: delta > 0 ? palette.ok : delta < 0 ? palette.danger : palette.slate }]}>
            {delta > 0 ? '+' : ''}
            {formatKg(delta)} kg seit {formatDayShort(recent[0].date)}
          </Text>
        )}
      </View>
      {recent.length > 1 && (
        <View
          style={styles.bars}
          accessible
          accessibilityLabel={`Schwerster Satz der letzten ${recent.length} Trainings: ${values.map(formatKg).join(', ')} Kilo`}
        >
          {recent.map((s, i) => {
            const h = 16 + ((values[i] - floor) / (max - floor || 1)) * 84;
            const isLast = i === recent.length - 1;
            return (
              <View key={s.date} style={styles.barCell}>
                <View style={[styles.bar, { height: h }, isLast && styles.barLatest]} />
                <Text style={styles.barLabel}>{formatDayShort(s.date)}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const PastExcercisesScreen = ({ route }) => {
  const { excerciseid, excercisename } = route.params;
  const [pastExercises, setPastExercises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const services = useServices();
  const [reloadKey, setReloadKey] = useState(0);
  useRemoteChanges(() => setReloadKey((k) => k + 1));

  useEffect(() => {
    const fetchPastExercises = async () => {
      if (!services) return;
      try {
        const history = await services.workouts.historyByExercise.execute({ exerciseId: excerciseid });
        setPastExercises(history);
      } catch (err) {
        setError(err.message || 'Verlauf konnte nicht geladen werden.');
      } finally {
        setLoading(false);
      }
    };

    fetchPastExercises();
  }, [excerciseid, services, reloadKey]);

  const renderItem = ({ item, index }) => {
    const open = selectedIndex === index;
    return (
      <View style={sheetRow(index, pastExercises.length)}>
        <Pressable
          onPress={() => setSelectedIndex(open ? null : index)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityHint={open ? 'Sätze ausblenden' : 'Sätze anzeigen'}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.rowDate}>{formatDayHeading(item.date)}</Text>
            <Text style={typography.muted}>
              {item.sets.length === 1 ? '1 Satz' : `${item.sets.length} Sätze`}, Ø {formatKg(item.avg)} kg
            </Text>
          </View>
          <Text style={styles.rowTop}>
            {formatKg(topWeight(item.sets))}
            <Text style={styles.rowUnit}> kg</Text>
          </Text>
          <Text style={[styles.chevron, open && { transform: [{ rotate: '90deg' }] }]}>›</Text>
        </Pressable>
        {open && (
          <View style={styles.sets}>
            {item.sets.map((set, idx) => (
              <View key={idx} style={styles.setRow}>
                <Text style={styles.setNo}>Satz {set.set}</Text>
                <Text style={styles.setValue}>
                  {set.reps} × {formatKg(set.weight)} kg
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  let empty = null;
  if (!services || loading) {
    empty = <SkeletonList rows={4} height={64} />;
  } else if (!error) {
    empty = (
      <EmptyState
        title="Noch kein Verlauf"
        description="Sobald du Sätze für diese Übung erfasst, siehst du hier deinen Fortschritt."
      />
    );
  }

  return (
    <FlatList
      style={styles.screen}
      data={loading ? [] : pastExercises}
      keyExtractor={(item) => item.date}
      renderItem={renderItem}
      extraData={selectedIndex}
      ListHeaderComponent={
        <>
          <ScreenTitle title={excercisename} />
          <Notice tone="error">{error}</Notice>
          {!loading && pastExercises.length > 0 && <ProgressBars sessions={pastExercises} />}
        </>
      }
      ListEmptyComponent={empty}
      contentContainerStyle={styles.content}
    />
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },

  chart: { marginBottom: spacing.lg, gap: spacing.md },
  chartHead: { gap: 4 },
  bigNumber: { fontFamily: fonts.displayBold, fontSize: 56, lineHeight: 60, color: palette.iron },
  bigUnit: { fontFamily: fonts.display, fontSize: 24, color: palette.slate },
  delta: { fontFamily: fonts.bodyBold, fontSize: 15 },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: 124,
    paddingTop: spacing.xs,
    borderBottomWidth: 0,
  },
  barCell: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, maxWidth: 44 },
  bar: { width: '100%', borderRadius: 3, backgroundColor: palette.ruleStrong },
  barLatest: { backgroundColor: palette.iron },
  barLabel: { fontFamily: fonts.body, fontSize: 11, color: palette.slate },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: 64,
  },
  rowDate: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: palette.iron },
  rowTop: { fontFamily: fonts.displayBold, fontSize: 24, color: palette.iron },
  rowUnit: { fontFamily: fonts.body, fontSize: 14, color: palette.slate },
  chevron: { fontFamily: fonts.body, fontSize: 26, color: palette.slate, width: 16, textAlign: 'center' },
  sets: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: palette.chalk,
  },
  setRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  setNo: { ...typography.muted },
  setValue: { fontFamily: fonts.display, fontSize: 18, color: palette.iron },
});

export default PastExcercisesScreen;
