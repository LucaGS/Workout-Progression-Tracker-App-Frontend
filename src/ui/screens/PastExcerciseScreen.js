// Progress of one exercise: how much stronger you got, your records, the next
// target and milestone, and every session with what improved.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, StyleSheet, Pressable } from 'react-native';
import { formatDayHeading, formatDayShort, formatKg, formatNumber } from '../../utils/dates';
import { useServices } from '../../app/useServices';
import { useRemoteChanges } from '../../sync/useRemoteChanges';
import { getCurrentUserId } from '../../services/session';
import EmptyState from '../components/EmptyState';
import SkeletonList from '../components/SkeletonList';
import { Notice, ScreenTitle, SectionLabel, sheetRow } from '../components/ui';
import { BarChart, Card, Delta, ProgressTrack, RecordBadge, Segments, StatTile, newBestFlags } from '../progress/components';
import {
  kg,
  milestoneText,
  recordTitle,
  repsLabel,
  sessionsLabel,
  targetLabel,
  weeksLabel,
  recordsLabel,
} from '../progress/text';
import { metricValue, changeFromPrevious } from '../../domain/progress';
import { palette, spacing, radius, typography, fonts } from '../theme';

const metricOptions = (kind) =>
  kind === 'weighted'
    ? [
        { value: 'e1rm', label: 'Maximum' },
        { value: 'weight', label: 'Gewicht' },
        { value: 'volume', label: 'Volumen' },
      ]
    : [
        { value: 'reps', label: 'Wdh. am Stück' },
        { value: 'volume', label: 'Wdh. gesamt' },
      ];

const metricHint = {
  e1rm: 'Geschätztes Maximum für eine Wiederholung, aus deinem besten Satz. Steigt, wenn du schwerer oder mehr Wiederholungen machst.',
  weight: 'Schwerster Satz pro Training.',
  volume: 'Gewicht × Wiederholungen, alle Sätze eines Trainings zusammen.',
  reps: 'Meiste Wiederholungen in einem Satz.',
};

const metricFormat = (metric, kind) => (v) =>
  metric === 'volume' && kind === 'weighted' ? formatNumber(v) : formatKg(v);

const Hero = ({ analysis }) => {
  const { kind, trend, bests, totalSessions } = analysis;
  const weighted = kind === 'weighted';
  const value = weighted ? bests.e1rm?.value : bests.reps?.value;
  return (
    <View style={styles.hero}>
      <Text style={styles.heroLabel}>{weighted ? 'Dein geschätztes Maximum' : 'Meiste Wiederholungen am Stück'}</Text>
      <Text style={styles.heroNumber} accessibilityRole="text">
        {weighted ? '≈ ' : ''}
        {formatKg(value)}
        <Text style={styles.heroUnit}>{weighted ? ' kg' : ' Wdh.'}</Text>
      </Text>
      {totalSessions > 1 && trend && trend.delta > 0 ? (
        <Text style={styles.heroTrend}>
          {weighted ? `+${kg(trend.delta)}` : `+${repsLabel(trend.delta)}`}
          {trend.percent !== null ? ` (+${trend.percent} %)` : ''} seit {formatDayShort(trend.since)}
        </Text>
      ) : (
        <Text style={typography.muted}>
          {totalSessions > 1 ? `Seit ${formatDayShort(trend.since)} hältst du dein Niveau.` : 'Dein Startwert. Ab dem nächsten Training siehst du, wie du dich steigerst.'}
        </Text>
      )}
    </View>
  );
};

const NextGoal = ({ analysis }) => {
  const { target, milestone, latest } = analysis;
  const m = milestoneText(milestone);
  return (
    <Card style={{ marginBottom: spacing.lg }}>
      <Text style={styles.cardLabel}>Ziel fürs nächste Training</Text>
      {target ? (
        <>
          <View style={styles.targetRow}>
            {target.options.map((o, i) => (
              <React.Fragment key={i}>
                {i > 0 && <Text style={styles.targetOr}>oder</Text>}
                <Text style={styles.targetValue}>{targetLabel(o)}</Text>
              </React.Fragment>
            ))}
          </View>
          <Text style={typography.muted}>
            Letztes Mal: {latest.topSet && latest.topSet.weight > 0 ? `${kg(latest.topSet.weight)} × ${latest.topSet.reps}` : repsLabel(latest.maxReps)}
            {target.options.length > 1 ? '. Schaffst du eins davon, hast du dich gesteigert.' : ' Schaffst du das, hast du dich gesteigert.'}
          </Text>
        </>
      ) : null}
      {m ? (
        <View style={styles.milestone}>
          <View style={styles.milestoneHead}>
            <Text style={styles.milestoneTitle}>{m.title}</Text>
            <Text style={typography.muted}>{Math.round(milestone.progress * 100)} %</Text>
          </View>
          <ProgressTrack progress={milestone.progress} color={palette.record} />
          <Text style={[typography.muted, { fontSize: 13 }]}>{m.detail}</Text>
        </View>
      ) : null}
    </Card>
  );
};

const Records = ({ analysis }) => {
  const { kind, bests, weekStreak, totalSessions, recordCount } = analysis;
  const weighted = kind === 'weighted';
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <SectionLabel>Bestwerte</SectionLabel>
      <View style={styles.tiles}>
        {weighted && bests.weight ? (
          <StatTile
            label={recordTitle('weight')}
            value={formatKg(bests.weight.value)}
            unit="kg"
            detail={`× ${bests.weight.reps}, am ${formatDayShort(bests.weight.date)}`}
            tone="record"
          />
        ) : null}
        {bests.reps ? (
          <StatTile
            label={weighted ? 'Meiste Wdh.' : 'Wdh. am Stück'}
            value={String(bests.reps.value)}
            unit="Wdh."
            detail={`${bests.reps.weight > 0 ? `mit ${kg(bests.reps.weight)}, ` : ''}am ${formatDayShort(bests.reps.date)}`}
            tone={weighted ? undefined : 'record'}
          />
        ) : null}
        {bests.volume ? (
          <StatTile
            label={weighted ? recordTitle('volume', kind) : 'Wdh. in einem Training'}
            value={weighted ? formatNumber(bests.volume.value) : String(bests.volume.value)}
            unit={weighted ? 'kg' : 'Wdh.'}
            detail={`am ${formatDayShort(bests.volume.date)}`}
          />
        ) : null}
        <StatTile
          label="Dranbleiben"
          value={weekStreak > 0 ? weeksLabel(weekStreak) : sessionsLabel(totalSessions)}
          detail={
            weekStreak > 1
              ? `in Folge trainiert. ${recordsLabel(recordCount)} bisher.`
              : `${sessionsLabel(totalSessions)}, ${recordsLabel(recordCount)} bisher.`
          }
        />
      </View>
    </View>
  );
};

const PastExcercisesScreen = ({ route }) => {
  const { excerciseid, excercisename } = route.params;
  const userId = route.params.userId || getCurrentUserId();
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [metric, setMetric] = useState(null);
  const services = useServices();
  const [reloadKey, setReloadKey] = useState(0);
  useRemoteChanges(() => setReloadKey((k) => k + 1));

  useEffect(() => {
    if (!services) return;
    let live = true;
    services.progress.exercise
      .execute({ userId, exerciseId: excerciseid })
      .then((a) => {
        if (!live) return;
        setAnalysis(a);
        setMetric((m) => m || a.metric);
      })
      .catch((err) => live && setError(err.message || 'Verlauf konnte nicht geladen werden.'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [excerciseid, userId, services, reloadKey]);

  const sessions = analysis?.sessions || [];
  const newestFirst = useMemo(() => [...sessions].reverse(), [sessions]);
  const kind = analysis?.kind || 'weighted';
  const activeMetric = metric || analysis?.metric || 'e1rm';
  const allValues = sessions.map((s) => metricValue(s, activeMetric, kind));
  // Gold bar = new best for the metric shown, so the colour matches the chart.
  const newBest = newBestFlags(allValues);
  const recent = sessions.slice(-12);
  const values = allValues.slice(-12);
  const fmt = metricFormat(activeMetric, kind);

  const renderItem = ({ item, index }) => {
    const open = selected === item.workoutId;
    const change = changeFromPrevious(item, kind === 'weighted' ? 'weight' : 'reps', kind);
    const weighted = kind === 'weighted';
    return (
      <View style={sheetRow(index, newestFirst.length)}>
        <Pressable
          onPress={() => setSelected(open ? null : item.workoutId)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityHint={open ? 'Sätze ausblenden' : 'Sätze anzeigen'}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.rowTitleLine}>
              <Text style={styles.rowDate}>{formatDayHeading(item.date)}</Text>
              {item.records.length > 0 && <RecordBadge small label={item.records.length > 1 ? `${item.records.length} Rekorde` : 'Rekord'} />}
            </View>
            <Text style={typography.muted}>
              {item.setCount === 1 ? '1 Satz' : `${item.setCount} Sätze`}
              {weighted ? `, ${formatNumber(item.volume)} kg Volumen` : `, ${item.totalReps} Wdh. gesamt`}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.rowTop}>
              {weighted ? formatKg(item.topWeight) : item.maxReps}
              <Text style={styles.rowUnit}>{weighted ? ' kg' : ' Wdh.'}</Text>
            </Text>
            {change !== null && change !== 0 ? (
              <Delta value={change} unit={weighted ? ' kg' : ' Wdh.'} style={{ fontSize: 13 }} />
            ) : null}
          </View>
          <Text style={[styles.chevron, open && { transform: [{ rotate: '90deg' }] }]}>›</Text>
        </Pressable>
        {open && (
          <View style={styles.sets}>
            {item.records.map((r) => (
              <Text key={r.type} style={styles.setRecord}>
                {recordTitle(r.type, kind)}
              </Text>
            ))}
            {item.sets.map((set, idx) => (
              <View key={idx} style={styles.setRow}>
                <Text style={styles.setNo}>Satz {set.setNumber}</Text>
                <Text style={styles.setValue}>{set.weight > 0 ? `${set.reps} × ${formatKg(set.weight)} kg` : repsLabel(set.reps)}</Text>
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
        description="Sobald du Sätze für diese Übung erfasst, siehst du hier, wie du stärker wirst: Bestwerte, Rekorde und dein nächstes Ziel."
      />
    );
  }

  const hasData = !loading && analysis && analysis.totalSessions > 0;

  return (
    <FlatList
      style={styles.screen}
      data={hasData ? newestFirst : []}
      keyExtractor={(item) => item.workoutId}
      renderItem={renderItem}
      extraData={selected}
      ListHeaderComponent={
        <>
          <ScreenTitle
            title={excercisename}
            subtitle={hasData ? `${sessionsLabel(analysis.totalSessions)} seit ${formatDayShort(sessions[0].date)}` : undefined}
          />
          <Notice tone="error">{error}</Notice>
          {hasData && (
            <>
              <Hero analysis={analysis} />
              {sessions.length > 1 && (
                <View style={styles.chartBlock}>
                  <Segments options={metricOptions(kind)} value={activeMetric} onChange={setMetric} />
                  <BarChart
                    values={values}
                    dates={recent.map((s) => s.date)}
                    highlight={newBest.slice(-12)}
                    formatValue={fmt}
                    height={140}
                    accessibilityLabel={`${metricOptions(kind).find((o) => o.value === activeMetric)?.label} der letzten ${recent.length} Trainings: ${values.map(fmt).join(', ')}`}
                  />
                  <View style={styles.legend}>
                    <View style={[styles.legendSwatch, { backgroundColor: palette.record }]} />
                    <Text style={styles.legendText}>Neuer Bestwert</Text>
                  </View>
                  <Text style={[typography.muted, { fontSize: 13 }]}>{metricHint[activeMetric]}</Text>
                </View>
              )}
              <NextGoal analysis={analysis} />
              <Records analysis={analysis} />
              <SectionLabel>Alle Trainings</SectionLabel>
            </>
          )}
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

  hero: { gap: 2, marginBottom: spacing.lg, marginTop: -spacing.sm },
  heroLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: palette.slate },
  heroNumber: { fontFamily: fonts.displayBold, fontSize: 64, lineHeight: 68, color: palette.iron },
  heroUnit: { fontFamily: fonts.display, fontSize: 26, color: palette.slate },
  heroTrend: { fontFamily: fonts.bodyBold, fontSize: 16, color: palette.ok },

  chartBlock: { gap: spacing.md, marginBottom: spacing.lg },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -spacing.xs },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontFamily: fonts.body, fontSize: 13, color: palette.slate },

  cardLabel: { fontFamily: fonts.bodyBold, fontSize: 14, color: palette.slate, textTransform: 'uppercase', letterSpacing: 0.6 },
  targetRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  targetValue: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 36, color: palette.iron },
  targetOr: { fontFamily: fonts.body, fontSize: 15, color: palette.slate },
  milestone: { gap: 6, paddingTop: spacing.sm, marginTop: spacing.xs, borderTopWidth: 1, borderTopColor: palette.rule },
  milestoneHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  milestoneTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: palette.iron },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: 64,
  },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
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
  setRecord: { fontFamily: fonts.bodyBold, fontSize: 14, color: palette.iron, paddingTop: 6 },
  setRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  setNo: { ...typography.muted },
  setValue: { fontFamily: fonts.display, fontSize: 18, color: palette.iron },
});

export default PastExcercisesScreen;
