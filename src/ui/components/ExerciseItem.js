import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { formatKg as formatWeight } from '../../utils/dates';
import { useServices } from '../../app/useServices';
import { Button } from './ui';
import { palette, spacing, radius, typography, fonts, plates } from '../theme';


// One exercise in a running workout. Each set is a plate: empty until it is
// logged, then filled with the plan's colour and labelled with reps × weight.
const ExerciseItem = ({ exercise, plate = plates[0], userid, trainingplanid, startedtrainingid, onLogged }) => {
  const setCount = Math.min(Number(exercise.sets) || 0, 10);
  const [logged, setLogged] = useState({});
  const [active, setActive] = useState(setCount > 0 ? 1 : null);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const services = useServices();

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
      setLogged((prev) => ({ ...prev, [active]: { reps: repsValue, weight: weightValue } }));
      // Keep weight and reps: the next set is usually the same.
      setActive(nextOpen(active));
      onLogged?.(exercise, active);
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

      <View style={styles.discs}>
        {Array.from({ length: setCount }).map((_, i) => {
          const n = i + 1;
          const entry = logged[n];
          const isActive = active === n && !entry;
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
                ]}
              >
                <Text style={[styles.discNumber, entry && { color: plate.ink }]}>{n}</Text>
              </View>
              <Text style={styles.discCaption} numberOfLines={1}>
                {entry ? `${entry.reps}×${formatWeight(entry.weight)}` : ' '}
              </Text>
            </Pressable>
          );
        })}
      </View>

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
  discCaption: { fontFamily: fonts.bodyMedium, fontSize: 13, color: palette.slate },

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
