import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { formatKg as formatWeight, formatDayShort } from '../../utils/dates';
import { useServices } from '../../app/useServices';
import { Button } from './ui';
import { palette, spacing, radius, typography, fonts, plates } from '../theme';
import { emptyBests, recordsForSet, volumeRecord } from '../../domain/progress';
import { PopIn } from '../progress/components';
import { recordTitle, recordValue, recordGain, setLabel, targetLabel } from '../progress/text';

// Better than the same set last time?
const beatsLast = (entry, last) => {
  if (!entry || !last) return false;
  if (entry.weight > last.weight) return true;
  return entry.weight === last.weight && entry.reps > last.reps;
};

// One exercise in a running workout. Each set is a plate: empty until it is
// logged, then filled with the plan's colour and labelled with reps × weight.
// `progress` is the exercise's history before this workout: it shows what to
// beat, and every logged set is checked against the records right away.
const ExerciseItem = ({ exercise, plate = plates[0], userid, trainingplanid, startedtrainingid, onLogged, progress }) => {
  const setCount = Math.min(Number(exercise.sets) || 0, 10);
  const [logged, setLogged] = useState({});
  const [active, setActive] = useState(setCount > 0 ? 1 : null);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const services = useServices();

  const hasHistory = !!progress && progress.totalSessions > 0;
  const last = hasHistory ? progress.latest : null;
  const lastSet = (n) => last?.sets.find((s) => s.setNumber === n) || null;
  const bestsRef = useRef(emptyBests());
  const volumeRef = useRef({ total: 0, fired: false });

  // History arrives after mount: take its records as the baseline and
  // pre-fill the weight from last time, unless the user already started.
  useEffect(() => {
    if (!progress || Object.keys(logged).length > 0) return;
    bestsRef.current = progress.bests || emptyBests();
    if (hasHistory && progress.kind === 'weighted' && weight === '') {
      const ref = lastSet(1) || last.topSet;
      if (ref && ref.weight > 0) setWeight(formatWeight(ref.weight));
    }
  }, [progress]);

  const doneCount = Object.keys(logged).length;
  const allDone = setCount > 0 && doneCount === setCount;

  // The next set still open after `after`, wrapping around.
  const nextOpen = (after) => {
    for (let i = 1; i < setCount; i += 1) {
      const n = ((after + i - 1) % setCount) + 1;
      if (!logged[n]) return n;
    }
    return null;
  };

  const handleSubmit = async () => {
    if (!services || active == null) return;
    const repsValue = parseInt(reps, 10);
    if (!repsValue || repsValue < 1) {
      setError('Trag die Wiederholungen ein.');
      return;
    }
    const weightValue = weight ? parseFloat(String(weight).replace(',', '.')) || 0 : 0;
    const payload = {
      workoutId: startedtrainingid,
      exerciseId: exercise.id,
      setNumber: active,
      reps: repsValue,
      weight: weightValue,
      trainingPlanId: trainingplanid,
      userId: userid,
    };
    setSaving(true);
    setError(null);
    try {
      await services.workouts.logSet.execute(payload);
      const kind = hasHistory ? progress.kind : weightValue > 0 ? 'weighted' : 'bodyweight';
      const check = recordsForSet(bestsRef.current, { weight: weightValue, reps: repsValue }, kind, new Date().toISOString());
      bestsRef.current = check.bests;
      const records = [...check.records];
      volumeRef.current.total += kind === 'weighted' ? repsValue * weightValue : repsValue;
      const vol = volumeRecord(bestsRef.current, volumeRef.current.total, kind);
      bestsRef.current = vol.bests;
      if (vol.record && !volumeRef.current.fired) {
        volumeRef.current.fired = true;
        records.push(vol.record);
      }
      setLogged((prev) => ({ ...prev, [active]: { reps: repsValue, weight: weightValue, record: check.records.length > 0 } }));
      setCelebration(records.length ? { key: Date.now(), setNumber: active, records, kind } : null);
      // Keep weight and reps: the next set is usually the same.
      setActive(nextOpen(active));
      onLogged?.(exercise, active, records);
    } catch (e) {
      setError(e.message || 'Satz nicht gespeichert. Versuche es noch einmal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.head}>
        <Text style={styles.name}>{exercise.name}</Text>
        <Text style={[typography.muted, allDone && { color: palette.ok, fontFamily: fonts.bodyBold }]}>
          {allDone ? 'Erledigt' : `${doneCount} von ${setCount}`}
        </Text>
      </View>

      {hasHistory ? (
        <View style={styles.memo}>
          <Text style={styles.memoLine} numberOfLines={2}>
            <Text style={styles.memoLabel}>Letztes Mal ({formatDayShort(last.date)}): </Text>
            {last.sets.map(setLabel).join(' · ')}
          </Text>
          {progress.target ? (
            <Text style={styles.memoLine}>
              <Text style={styles.memoLabel}>Ziel: </Text>
              <Text style={styles.memoTarget}>{progress.target.options.map(targetLabel).join(' oder ')}</Text>
            </Text>
          ) : null}
        </View>
      ) : progress ? (
        <Text style={styles.memoLine}>Erstes Mal: heute setzt du deinen Startwert.</Text>
      ) : null}

      <View style={styles.discs}>
        {Array.from({ length: setCount }).map((_, i) => {
          const n = i + 1;
          const entry = logged[n];
          const isActive = active === n && !entry;
          const better = beatsLast(entry, lastSet(n));
          return (
            <Pressable
              key={n}
              disabled={!!entry}
              onPress={() => {
                setActive(n);
                setError(null);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive, disabled: !!entry }}
              accessibilityLabel={
                entry ? `Satz ${n}: ${entry.reps} Wiederholungen, ${formatWeight(entry.weight)} Kilo` : `Satz ${n} eintragen`
              }
              style={styles.discCell}
            >
              <View
                style={[
                  styles.disc,
                  isActive && { borderColor: palette.iron, borderWidth: 3 },
                  entry && { backgroundColor: plate.color, borderColor: plate.color },
                  entry?.record && styles.discRecord,
                ]}
              >
                <Text style={[styles.discNumber, entry && { color: plate.ink }]}>{n}</Text>
              </View>
              <Text style={[styles.discCaption, better && styles.discCaptionBetter]} numberOfLines={1}>
                {entry ? (entry.weight > 0 ? `${formatWeight(entry.weight)}×${entry.reps}` : `${entry.reps} Wdh.`) : ' '}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {celebration ? (
        <PopIn key={celebration.key} style={styles.celebration}>
          <Text style={styles.celebrationTitle}>
            {celebration.records.length > 1 ? `${celebration.records.length} neue Rekorde!` : 'Neuer Rekord!'}
          </Text>
          {celebration.records.map((r) => (
            <View key={r.type} style={{ gap: 1 }}>
              <Text style={styles.celebrationLine}>
                {recordTitle(r.type, celebration.kind)}: {recordValue(r, celebration.kind)}
              </Text>
              {recordGain(r, celebration.kind) ? <Text style={styles.celebrationGain}>{recordGain(r, celebration.kind)}</Text> : null}
            </View>
          ))}
        </PopIn>
      ) : null}

      {!allDone && active != null && (
        <View style={styles.entry}>
          <View style={styles.entryRow}>
            <View style={styles.entryField}>
              <TextInput
                style={styles.entryInput}
                placeholder="0"
                placeholderTextColor={palette.ruleStrong}
                keyboardType="decimal-pad"
                value={weight}
                onChangeText={setWeight}
                accessibilityLabel={`Gewicht für Satz ${active} in Kilo`}
                selectTextOnFocus
              />
              <Text style={styles.entryUnit}>Gewicht in kg</Text>
            </View>
            <Text style={styles.times}>×</Text>
            <View style={styles.entryField}>
              <TextInput
                style={styles.entryInput}
                placeholder="0"
                placeholderTextColor={palette.ruleStrong}
                keyboardType="number-pad"
                value={reps}
                onChangeText={setReps}
                onSubmitEditing={handleSubmit}
                accessibilityLabel={`Wiederholungen für Satz ${active}`}
                selectTextOnFocus
              />
              <Text style={styles.entryUnit}>Wiederholungen</Text>
            </View>
          </View>
          {lastSet(active) ? (
            <Text style={styles.lastHint}>
              Satz {active} letztes Mal:{' '}
              {lastSet(active).weight > 0
                ? `${formatWeight(lastSet(active).weight)} kg × ${lastSet(active).reps}`
                : `${lastSet(active).reps} Wdh.`}
            </Text>
          ) : null}
          <Button
            label={saving ? 'Wird gespeichert' : `Satz ${active} speichern`}
            onPress={handleSubmit}
            disabled={saving}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      )}
    </View>
  );
};

const DISC = 48;

const styles = StyleSheet.create({
  container: {
    backgroundColor: palette.paper,
    borderWidth: 1.5,
    borderColor: palette.rule,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  name: { ...typography.heading, flex: 1 },

  discs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  discCell: { alignItems: 'center', width: DISC + 8, gap: 4 },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    borderWidth: 2,
    borderColor: palette.ruleStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discNumber: { fontFamily: fonts.displayBold, fontSize: 20, color: palette.iron },
  discRecord: { borderWidth: 4, borderColor: palette.record },
  discCaption: { fontFamily: fonts.bodyMedium, fontSize: 13, color: palette.slate },
  discCaptionBetter: { color: palette.ok, fontFamily: fonts.bodyBold },

  memo: { gap: 2, marginTop: -spacing.xs },
  memoLine: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: palette.slate },
  memoLabel: { fontFamily: fonts.bodyMedium, color: palette.slate },
  memoTarget: { fontFamily: fonts.bodyBold, color: palette.iron },
  lastHint: { fontFamily: fonts.body, fontSize: 13, color: palette.slate },

  celebration: {
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: palette.recordSoft,
    borderWidth: 1.5,
    borderColor: palette.record,
  },
  celebrationTitle: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 28, color: palette.iron },
  celebrationLine: { fontFamily: fonts.bodyBold, fontSize: 15, color: palette.iron },
  celebrationGain: { fontFamily: fonts.body, fontSize: 14, color: palette.slate },

  entry: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: palette.rule },
  entryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  entryField: { flex: 1, gap: 4 },
  entryInput: {
    width: '100%',
    borderBottomWidth: 2,
    borderBottomColor: palette.iron,
    paddingHorizontal: 4,
    fontFamily: fonts.displayBold,
    fontSize: 40,
    lineHeight: 48,
    color: palette.iron,
    paddingVertical: 2,
    minHeight: 52,
  },
  entryUnit: { fontFamily: fonts.bodyMedium, fontSize: 15, color: palette.slate },
  times: { fontFamily: fonts.display, fontSize: 28, lineHeight: 52, color: palette.slate },
  error: { fontFamily: fonts.bodyMedium, fontSize: 14, color: palette.danger },
});

export default ExerciseItem;
