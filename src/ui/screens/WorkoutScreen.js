import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import ExerciseItem from '../components/ExerciseItem';
import SkeletonList from '../components/SkeletonList';
import EmptyState from '../components/EmptyState';
import { Button, Notice, ScreenTitle } from '../components/ui';
import { palette, spacing, typography, plateForPlan } from '../theme';
import { useServices } from '../../app/useServices';

const WorkoutScreen = ({ route, navigation }) => {
  const { userId, trainingplanid, trainingplanname, plateIndex, startedTrainingId } = route.params;
  const plate = plateForPlan(plateIndex, trainingplanid);
  const [exercises, setExercises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loggedCount, setLoggedCount] = useState(0);
  const startedAt = useMemo(() => new Date(), []);
  const services = useServices();

  useEffect(() => {
    const fetchExercises = async () => {
      if (!services) return;
      setLoading(true);
      setError(null);
      try {
        const data = await services.exercises.listForPlan.execute({ userId, trainingPlanId: trainingplanid });
        setExercises(data.filter((ex) => (Number(ex.sets) || 0) > 0));
      } catch (err) {
        setError(err.message || 'Übungen konnten nicht geladen werden.');
      } finally {
        setLoading(false);
      }
    };

    fetchExercises();
  }, [userId, trainingplanid, services]);

  const totalSets = exercises.reduce((sum, ex) => sum + Math.min(Number(ex.sets) || 0, 10), 0);
  const progress = totalSets ? loggedCount / totalSets : 0;
  const time = startedAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  const header = (
    <>
      <ScreenTitle title={trainingplanname || 'Workout'} accent={plate.color} subtitle={`Gestartet um ${time} Uhr`} />
      {totalSets > 0 && (
        <View style={styles.progress} accessibilityLabel={`${loggedCount} von ${totalSets} Sätzen erfasst`}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: plate.color }]} />
          </View>
          <Text style={typography.muted}>
            {loggedCount} von {totalSets} Sätzen
          </Text>
        </View>
      )}
      <Notice tone="error">{error}</Notice>
    </>
  );

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <FlatList
        data={!services || loading ? [] : exercises}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <ExerciseItem
            exercise={item}
            plate={plate}
            userid={userId}
            trainingplanid={trainingplanid}
            startedtrainingid={startedTrainingId}
            onLogged={() => setLoggedCount((c) => c + 1)}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !services || loading ? (
            <SkeletonList rows={3} height={150} />
          ) : (
            <EmptyState
              title="Keine Übungen im Plan"
              description="Geh zurück zum Plan und füge Übungen hinzu."
              actionLabel="Zurück zum Plan"
              onAction={() => navigation.goBack()}
            />
          )
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        style={{ flex: 1 }}
      />
      {exercises.length > 0 && (
        <View style={styles.dock}>
          <Button
            label={loggedCount === totalSets ? 'Workout abschließen' : 'Workout beenden'}
            variant={loggedCount === totalSets ? 'primary' : 'secondary'}
            onPress={() => navigation.goBack()}
            accessibilityHint="Erfasste Sätze sind bereits gespeichert"
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  progress: { gap: 6, marginTop: -spacing.sm, marginBottom: spacing.lg },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: palette.rule, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  dock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: palette.rule,
    backgroundColor: palette.chalk,
  },
});

export default WorkoutScreen;
