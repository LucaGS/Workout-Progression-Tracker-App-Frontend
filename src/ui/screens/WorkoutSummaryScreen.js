// Shown right after a workout: what you did, what you beat, and how it
// compares with last time.
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useServices } from '../../app/useServices';
import { getCurrentUserId } from '../../services/session';
import { Button, Notice, SectionLabel, sheetRow } from '../components/ui';
import SkeletonList from '../components/SkeletonList';
import { Card, Delta, MiniBars, PlateBurst, PopIn, RecordBadge, StatTile } from '../progress/components';
import { kg, recordGain, recordTitle, recordValue, recordsLabel, repsLabel } from '../progress/text';
import { metricValue } from '../../domain/progress';
import { formatKg, formatNumber } from '../../utils/dates';
import { palette, spacing, typography, fonts, plateForPlan } from '../theme';

const minutesBetween = (from, to) => Math.max(1, Math.round((new Date(to) - new Date(from)) / 60000));

const headline = (summary) => {
  const n = summary.records.length;
  if (n > 0) return { title: n === 1 ? 'Neuer Rekord!' : `${n} neue Rekorde!`, text: 'Du warst heute stärker als je zuvor.' };
  if (summary.improved > 0) {
    return {
      title: 'Stärker als letztes Mal',
      text:
        summary.improved === 1
          ? 'Bei einer Übung hast du dich gegenüber dem letzten Training gesteigert.'
          : `Bei ${summary.improved} Übungen hast du dich gegenüber dem letzten Training gesteigert.`,
    };
  }
  if (summary.exercises.every((e) => !e.session.previous)) {
    return { title: 'Startwerte gesetzt', text: 'Ab dem nächsten Training siehst du hier, wo du dich steigerst.' };
  }
  return { title: 'Workout erledigt', text: 'Dranbleiben zählt. Jedes Training macht den nächsten Rekord wahrscheinlicher.' };
};

const WorkoutSummaryScreen = ({ route, navigation }) => {
  const { workoutId, trainingplanid, plateIndex, startedAt } = route.params;
  const userId = route.params.userId || getCurrentUserId();
  const plate = plateForPlan(plateIndex, trainingplanid);
  const services = useServices();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!services) return;
    services.progress.workoutSummary
      .execute({ userId, workoutId })
      .then(setSummary)
      .catch((e) => setError(e.message || 'Bilanz konnte nicht geladen werden.'));
  }, [services, userId, workoutId]);

  if (!summary) {
    return (
      <View style={[styles.screen, styles.content]}>
        <Notice tone="error">{error}</Notice>
        {!error && <SkeletonList rows={4} height={72} />}
      </View>
    );
  }

  const head = headline(summary);
  const hasRecords = summary.records.length > 0;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <PopIn>
          <View style={[styles.stripe, { backgroundColor: hasRecords ? palette.record : plate.color }]} />
          <Text style={styles.title} accessibilityRole="header">
            {head.title}
          </Text>
          <Text style={[typography.body, { color: palette.slate }]}>{head.text}</Text>
          {startedAt ? (
            <Text style={[typography.muted, { marginTop: 4 }]}>
              {route.params.trainingplanname ? `${route.params.trainingplanname} · ` : ''}
              {minutesBetween(startedAt, new Date())} Minuten
            </Text>
          ) : null}
        </PopIn>

        <View style={styles.tiles}>
          <StatTile label="Sätze" value={String(summary.setCount)} detail={`${summary.totalReps} Wiederholungen`} />
          {summary.volume > 0 ? (
            <StatTile
              label="Bewegt"
              value={formatNumber(summary.volume)}
              unit="kg"
              detail={
                summary.volumeChangePercent !== null
                  ? `${summary.volumeChangePercent >= 0 ? '+' : '−'}${Math.abs(summary.volumeChangePercent)} % zu letztem Mal`
                  : 'Gewicht × Wiederholungen'
              }
            />
          ) : null}
        </View>

        {hasRecords && (
          <View style={styles.section}>
            <SectionLabel>Deine Rekorde</SectionLabel>
            <View style={{ gap: spacing.sm }}>
              {summary.records.map((r, i) => (
                <PopIn key={`${r.name}-${r.type}`} delay={150 + i * 90}>
                  <Card tone="record" style={{ gap: 2 }}>
                    <Text style={styles.recordName}>{r.name}</Text>
                    <Text style={styles.recordValue}>
                      {recordTitle(r.type, r.kind)}: {recordValue(r, r.kind)}
                    </Text>
                    {recordGain(r, r.kind) ? <Text style={typography.muted}>{recordGain(r, r.kind)}</Text> : null}
                  </Card>
                </PopIn>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <SectionLabel>Übungen</SectionLabel>
          <View>
            {summary.exercises.map((e, index) => {
              const weighted = e.kind === 'weighted';
              const s = e.session;
              const prev = s.previous;
              const main = weighted ? 'e1rm' : 'reps';
              const change = prev ? metricValue(s, main, e.kind) - metricValue(prev, main, e.kind) : null;
              const history = e.analysis.sessions;
              return (
                <Pressable
                  key={e.exerciseId}
                  onPress={() =>
                    navigation.navigate('PastExcercisesScreen', { userId, excerciseid: e.exerciseId, excercisename: e.name })
                  }
                  accessibilityRole="button"
                  accessibilityHint="Zeigt deinen Fortschritt bei dieser Übung"
                  style={({ pressed }) => [sheetRow(index, summary.exercises.length), styles.exRow, pressed && { opacity: 0.6 }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.exTitle}>
                      <Text style={styles.exName}>{e.name}</Text>
                      {s.records.length > 0 && <RecordBadge small />}
                    </View>
                    <Text style={typography.muted}>
                      {weighted && s.topSet ? `Bester Satz ${kg(s.topSet.weight)} × ${s.topSet.reps}` : `Bis zu ${repsLabel(s.maxReps)}`}
                    </Text>
                    {prev ? (
                      <Text style={typography.muted}>
                        {change > 0 ? 'Gesteigert: ' : change < 0 ? 'Diesmal etwas weniger: ' : 'Gleich wie letztes Mal'}
                        {change !== 0 ? (
                          <Delta
                            value={change}
                            unit={weighted ? ' kg' : ' Wdh.'}
                            suffix={weighted ? ' Maximum' : ''}
                            style={{ fontSize: 14 }}
                          />
                        ) : null}
                      </Text>
                    ) : (
                      <Text style={typography.muted}>Erstes Mal: Startwert gesetzt</Text>
                    )}
                  </View>
                  <MiniBars
                    values={history.map((h) => metricValue(h, main, e.kind))}
                  />
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <View style={styles.dock}>
        <Button label="Fertig" onPress={() => navigation.goBack()} />
      </View>
      {hasRecords ? <PlateBurst /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.lg },
  stripe: { width: 56, height: 8, borderRadius: 2, marginBottom: spacing.sm },
  title: { fontFamily: fonts.displayBold, fontSize: 44, lineHeight: 48, color: palette.iron, marginBottom: 4 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  section: { gap: 0 },
  recordName: { fontFamily: fonts.bodyMedium, fontSize: 14, color: palette.slate },
  recordValue: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: palette.iron },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  exTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  exName: { ...typography.subtitle },
  chevron: { fontFamily: fonts.body, fontSize: 26, color: palette.slate, width: 14, textAlign: 'center' },
  dock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: palette.rule,
    backgroundColor: palette.chalk,
  },
});

export default WorkoutSummaryScreen;
