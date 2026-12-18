import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import EmptyState from '../components/EmptyState';
import SkeletonList from '../components/SkeletonList';
import { Button, Field, Notice, ScreenTitle, SectionLabel, TextAction, sheetRow } from '../components/ui';
import { palette, spacing, radius, typography, fonts, plateForPlan } from '../theme';
import { useServices } from '../../app/useServices';
import { useRemoteChanges } from '../../sync/useRemoteChanges';
import { RecordBadge } from '../progress/components';
import { kg, repsLabel } from '../progress/text';

const setsLabel = (n) => (Number(n) === 1 ? '1 Satz' : `${n} Sätze`);

const SetPips = ({ count, color }) => (
  <View style={styles.pips} accessible={false}>
    {Array.from({ length: Math.min(Number(count) || 0, 10) }).map((_, i) => (
      <View key={i} style={[styles.pip, { borderColor: color }]} />
    ))}
  </View>
);

const TrainingPlanScreen = ({ route, navigation }) => {
  const { userId, trainingplanid, trainingplanname, plateIndex } = route.params;
  const plate = plateForPlan(plateIndex, trainingplanid);
  const [exercises, setExercises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseSets, setNewExerciseSets] = useState('3');
  const [availableExercises, setAvailableExercises] = useState([]);
  const [availableFilter, setAvailableFilter] = useState('');
  const [starting, setStarting] = useState(false);
  const [progress, setProgress] = useState({});
  const services = useServices();

  const exerciseNameInputRef = useRef(null);
  const listRef = useRef(null);

  const fetchExercises = async ({ silent = false } = {}) => {
    if (!services) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await services.exercises.listForPlan.execute({ userId, trainingPlanId: trainingplanid });
      setExercises(data);
      const available = await services.exercises.listAvailable.execute({ userId, trainingPlanId: trainingplanid });
      setAvailableExercises(available);
      services.progress.overview
        .execute({ userId })
        .then((o) => setProgress(o.byExercise))
        .catch(() => {});
    } catch (err) {
      setError(err.message || 'Übungen konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (services) {
      fetchExercises();
    }
  }, [userId, trainingplanid, services]);

  useFocusEffect(
    useCallback(() => {
      fetchExercises();
    }, [userId, trainingplanid, services]),
  );

  useRemoteChanges(() => fetchExercises({ silent: true }));

  if (!services) {
    return (
      <View style={styles.screen}>
        <View style={styles.content}>
          <SkeletonList rows={4} height={64} />
        </View>
      </View>
    );
  }

  const handleAddExercise = async () => {
    const sets = parseInt(newExerciseSets, 10);
    if (!newExerciseName.trim()) {
      Alert.alert('Name fehlt', 'Gib der Übung einen Namen, zum Beispiel „Bankdrücken“.');
      return;
    }
    if (!sets || sets < 1) {
      Alert.alert('Sätze fehlen', 'Trag ein, wie viele Sätze du machen willst (1 bis 10).');
      return;
    }

    try {
      const name = newExerciseName.trim();
      await services.exercises.create.execute({
        userId,
        trainingPlanId: trainingplanid,
        name,
        sets,
      });
      await fetchExercises();
      setNewExerciseName('');
      setStatus(`${name} hinzugefügt.`);
      exerciseNameInputRef.current?.focus();
    } catch (createErr) {
      Alert.alert('Übung nicht hinzugefügt', createErr.message || 'Versuche es noch einmal.');
    }
  };

  const handleAddExistingExercise = async (exercise) => {
    try {
      await services.exercises.addExisting.execute({ exerciseId: exercise.id, trainingPlanId: trainingplanid });
      await fetchExercises();
      setStatus(`${exercise.name} hinzugefügt.`);
    } catch (err) {
      Alert.alert('Übung nicht hinzugefügt', err.message || 'Versuche es noch einmal.');
    }
  };

  const handleDeleteExercise = (exercise) => {
    Alert.alert(
      `${exercise.name} entfernen?`,
      'Die Übung wird aus diesem Plan entfernt. In anderen Plänen bleibt sie erhalten.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Entfernen',
          style: 'destructive',
          onPress: async () => {
            try {
              await services.exercises.softDelete.execute(exercise.id);
              await fetchExercises();
              setStatus(`${exercise.name} entfernt.`);
            } catch (deleteErr) {
              Alert.alert('Übung nicht entfernt', deleteErr.message || 'Versuche es noch einmal.');
            }
          },
        },
      ],
    );
  };

  const startWorkout = async () => {
    if (exercises.length === 0) {
      Alert.alert('Noch keine Übungen', 'Füge mindestens eine Übung hinzu, bevor du das Workout startest.');
      return;
    }
    setStarting(true);
    try {
      const workout = await services.workouts.start.execute({ userId, trainingPlanId: trainingplanid });
      setStatus(null);
      navigation.navigate('WorkoutScreen', {
        userId,
        trainingplanid,
        trainingplanname,
        plateIndex,
        startedTrainingId: workout.id,
      });
    } catch (err) {
      Alert.alert('Workout nicht gestartet', err.message || 'Versuche es noch einmal.');
    } finally {
      setStarting(false);
    }
  };

  const filter = availableFilter.trim().toLowerCase();
  const filteredAvailable = availableExercises.filter((ex) => ex.name.toLowerCase().includes(filter));

  const progressLine = (a) => {
    if (!a || !a.totalSessions) return null;
    const best = a.kind === 'weighted' ? `Bestwert ${kg(a.bests.weight.value)}` : `Bestwert ${repsLabel(a.bests.reps.value)}`;
    return (
      <View style={styles.exerciseMeta}>
        <Text style={typography.muted}>
          {best}
          {a.trend && a.trend.percent > 0 ? <Text style={styles.trend}> · +{a.trend.percent} %</Text> : null}
        </Text>
        {a.latest.records.length > 0 ? <RecordBadge small /> : null}
      </View>
    );
  };

  const renderItem = ({ item, index }) => (
    <View style={[sheetRow(index, exercises.length), styles.exerciseRow]}>
      <Pressable
        onPress={() =>
          navigation.navigate('PastExcercisesScreen', {
            userId,
            excerciseid: item.id,
            excercisename: item.name,
          })
        }
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${setsLabel(item.sets)}`}
        accessibilityHint="Zeigt deinen Fortschritt bei dieser Übung"
        style={({ pressed }) => [styles.exerciseMain, pressed && { opacity: 0.6 }]}
      >
        <Text style={styles.exerciseName}>{item.name}</Text>
        <View style={styles.exerciseMeta}>
          <SetPips count={item.sets} color={plate.color} />
          <Text style={typography.muted}>{setsLabel(item.sets)}</Text>
        </View>
        {progressLine(progress[item.id])}
      </Pressable>
      <TextAction label="Entfernen" tone="muted" accessibilityLabel={`${item.name} entfernen`} onPress={() => handleDeleteExercise(item)} />
    </View>
  );

  const header = (
    <>
      <ScreenTitle
        title={trainingplanname}
        accent={plate.color}
        right={
          <TextAction
            label="Verlauf"
            onPress={() => navigation.navigate('PastWorkoutScreen', { userId, trainingPlanId: trainingplanid, plateIndex })}
          />
        }
      />
      <Notice>{status}</Notice>
      <Notice tone="error">{error}</Notice>
      {!loading && exercises.length > 0 ? <SectionLabel>Übungen</SectionLabel> : null}
    </>
  );

  const footer = (
    <View style={styles.addSection}>
      <SectionLabel>Übung hinzufügen</SectionLabel>

      {availableExercises.length > 0 && (
        <View style={styles.block}>
          <Text style={typography.muted}>Aus deinen anderen Plänen</Text>
          {availableExercises.length > 6 && (
            <Field placeholder="Übungen durchsuchen" value={availableFilter} onChangeText={setAvailableFilter} />
          )}
          <View style={styles.chips}>
            {filteredAvailable.slice(0, 12).map((ex) => (
              <Pressable
                key={ex.id}
                onPress={() => handleAddExistingExercise(ex)}
                accessibilityRole="button"
                accessibilityLabel={`${ex.name} hinzufügen`}
                style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
              >
                <Text style={styles.chipPlus}>+</Text>
                <Text style={styles.chipText}>{ex.name}</Text>
              </Pressable>
            ))}
            {filteredAvailable.length === 0 && <Text style={typography.muted}>Keine Übung passt zu „{availableFilter}“.</Text>}
          </View>
        </View>
      )}

      <View style={styles.block}>
        {availableExercises.length > 0 && <Text style={typography.muted}>Oder neu anlegen</Text>}
        <View style={styles.formRow}>
          <Field
            ref={exerciseNameInputRef}
            label="Name"
            placeholder="z. B. Kniebeuge"
            value={newExerciseName}
            onChangeText={setNewExerciseName}
            style={{ flex: 1 }}
            returnKeyType="next"
          />
          <Field
            label="Sätze"
            value={newExerciseSets}
            onChangeText={setNewExerciseSets}
            keyboardType="number-pad"
            maxLength={2}
            style={{ width: 76 }}
            inputStyle={{ textAlign: 'center' }}
            onSubmitEditing={handleAddExercise}
          />
        </View>
        <Button label="Übung anlegen" variant="secondary" onPress={handleAddExercise} />
      </View>
    </View>
  );

  let empty = null;
  if (loading) {
    empty = <SkeletonList rows={3} height={72} />;
  } else if (exercises.length === 0) {
    empty = (
      <EmptyState
        title="Noch keine Übungen"
        description="Füge unten deine erste Übung hinzu. Danach kannst du das Workout starten."
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <FlatList
        ref={listRef}
        data={loading ? [] : exercises}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        extraData={progress}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={loading ? null : footer}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        style={{ flex: 1 }}
      />

      <View style={styles.dock}>
        <Button
          label={starting ? 'Workout wird gestartet' : 'Workout starten'}
          onPress={startWorkout}
          disabled={starting || loading}
        />
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.md },
  exerciseMain: { flex: 1, paddingVertical: spacing.md, paddingLeft: spacing.md, gap: 6 },
  exerciseName: { ...typography.subtitle },
  exerciseMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  trend: { fontFamily: fonts.bodyBold, color: palette.ok },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },

  addSection: { marginTop: spacing.xl, gap: spacing.md },
  block: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: palette.ruleStrong,
    backgroundColor: palette.paper,
  },
  chipPressed: { backgroundColor: palette.rule },
  chipPlus: { fontFamily: fonts.bodyBold, fontSize: 17, color: palette.slate },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: palette.iron },
  formRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },

  dock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: palette.rule,
    backgroundColor: palette.chalk,
  },
});

export default TrainingPlanScreen;
