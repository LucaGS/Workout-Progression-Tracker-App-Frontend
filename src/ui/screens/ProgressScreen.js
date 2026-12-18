// Overview over all exercises: consistency, recent records and how each
// exercise developed.
import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useServices } from '../../app/useServices';
import { useRemoteChanges } from '../../sync/useRemoteChanges';
import { getCurrentUserId } from '../../services/session';
import EmptyState from '../components/EmptyState';
import SkeletonList from '../components/SkeletonList';
import { Notice, ScreenTitle, SectionLabel, sheetRow } from '../components/ui';
import { Card, MiniBars, RecordBadge, StatTile } from '../progress/components';
import { kg, recordTitle, recordValue, recordsLabel, repsLabel, weeksLabel } from '../progress/text';
import { metricValue } from '../../domain/progress';
import { formatDayShort, formatKg } from '../../utils/dates';
import { palette, spacing, typography, fonts } from '../theme';

const daysAgo = (date) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const days = Math.round((start - d) / 86400000);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 7) return `vor ${days} Tagen`;
  return `am ${formatDayShort(date)}`;
};

const ProgressScreen = ({ navigation, route }) => {
  const userId = route.params?.userId || getCurrentUserId();
  const services = useServices();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    if (!services) return;
    services.progress.overview
      .execute({ userId })
      .then(setData)
      .catch((e) => setError(e.message || 'Fortschritt konnte nicht geladen werden.'));
  }, [services, userId]);

  useFocusEffect(load);
  useRemoteChanges(load);

  const open = (e) => navigation.navigate('PastExcercisesScreen', { userId, excerciseid: e.exerciseId, excercisename: e.name });

  const renderItem = ({ item, index }) => {
    const a = item.analysis;
    const weighted = a.kind === 'weighted';
    const last = a.latest;
    return (
      <Pressable
        onPress={() => open(item)}
        accessibilityRole="button"
        accessibilityHint="Zeigt deinen Fortschritt bei dieser Übung"
        style={({ pressed }) => [sheetRow(index, data.exercises.length), styles.row, pressed && { opacity: 0.6 }]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.rowTitle}>
            <Text style={styles.name} numberOfLines={1}>
              {item.name}
            </Text>
            {last.records.length > 0 && <RecordBadge small />}
          </View>
          <Text style={typography.muted} numberOfLines={1}>
            {weighted ? `Bestwert ${kg(a.bests.weight.value)}` : `Bestwert ${repsLabel(a.bests.reps.value)}`}
            {a.trend && a.trend.percent > 0 ? (
              <Text style={styles.trend}> · +{a.trend.percent} %</Text>
            ) : a.trend && a.trend.delta > 0 && !weighted ? (
              <Text style={styles.trend}> · +{a.trend.delta}</Text>
            ) : null}
          </Text>
          <Text style={[typography.muted, { fontSize: 13 }]}>Zuletzt {daysAgo(last.date)}</Text>
        </View>
        <MiniBars values={a.sessions.map((s) => metricValue(s, a.metric, a.kind))} />
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    );
  };

  const hasData = data && data.exercises.length > 0;

  const header = (
    <>
      <ScreenTitle title="Fortschritt" subtitle={hasData ? `${data.totalWorkouts} Workouts bisher` : undefined} />
      <Notice tone="error">{error}</Notice>
      {hasData && (
        <>
          <View style={styles.tiles}>
            <StatTile
              label="Wochen in Folge"
              value={String(data.weekStreak)}
              detail={data.weekStreak > 1 ? 'Nicht abreißen lassen.' : data.weekStreak === 1 ? 'Nächste Woche wieder, dann läuft die Serie.' : 'Ein Training diese Woche startet eine Serie.'}
            />
            <StatTile
              label="Rekorde, 30 Tage"
              value={String(data.recordsLast30)}
              detail={data.recordsLast7 > 0 ? `${recordsLabel(data.recordsLast7)} diese Woche` : `${data.workoutsLast30} Workouts in 30 Tagen`}
              tone={data.recordsLast7 > 0 ? 'record' : undefined}
            />
          </View>

          {data.recentRecords.length > 0 && (
            <View style={styles.section}>
              <SectionLabel>Neueste Rekorde</SectionLabel>
              <Card style={{ gap: 0, paddingVertical: spacing.xs }}>
                {data.recentRecords.map((r, i) => (
                  <Pressable
                    key={`${r.exerciseId}-${r.date}`}
                    onPress={() => open(r)}
                    accessibilityRole="button"
                    style={[styles.recordRow, i > 0 && styles.recordDivider]}
                  >
                    <View style={styles.recordDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recordName}>{r.name}</Text>
                      <Text style={typography.muted}>
                        {recordTitle(r.record.type, r.kind)}: {recordValue(r.record, r.kind)}
                      </Text>
                    </View>
                    <Text style={[typography.muted, { fontSize: 13 }]}>{daysAgo(r.date)}</Text>
                  </Pressable>
                ))}
              </Card>
            </View>
          )}

          <SectionLabel>Übungen</SectionLabel>
        </>
      )}
    </>
  );

  let empty = null;
  if (!services || (!data && !error)) empty = <SkeletonList rows={4} height={72} />;
  else if (data && !hasData)
    empty = (
      <EmptyState
        title="Noch kein Fortschritt"
        description="Starte ein Workout und erfasse deine Sätze. Danach siehst du hier Rekorde, Serien und wie jede Übung stärker wird."
      />
    );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={hasData ? data.exercises : []}
      keyExtractor={(e) => e.exerciseId}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
    />
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  section: { marginBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, minHeight: 76 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  name: { ...typography.subtitle, flexShrink: 1 },
  trend: { fontFamily: fonts.bodyBold, color: palette.ok },
  chevron: { fontFamily: fonts.body, fontSize: 26, color: palette.slate, width: 14, textAlign: 'center' },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  recordDivider: { borderTopWidth: 1, borderTopColor: palette.rule },
  recordDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.record },
  recordName: { fontFamily: fonts.bodyBold, fontSize: 16, color: palette.iron },
});

export default ProgressScreen;
