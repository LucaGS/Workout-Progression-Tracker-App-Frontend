import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import EmptyState from '../components/EmptyState';
import SkeletonList from '../components/SkeletonList';
import { Notice, ScreenTitle } from '../components/ui';
import { palette, spacing, radius, typography, fonts, plateForPlan } from '../theme';
import { formatDayHeading, formatTime, formatKg } from '../../utils/dates';
import { useServices } from '../../app/useServices';
import { useRemoteChanges } from '../../sync/useRemoteChanges';

const PastWorkoutScreen = ({ route, navigation }) => {
  const { userId, trainingPlanId, plateIndex } = route.params;
  const plate = plateForPlan(plateIndex, trainingPlanId);
  const [pastWorkouts, setPastWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const services = useServices();
  const [reloadKey, setReloadKey] = useState(0);
  useRemoteChanges(() => setReloadKey((k) => k + 1));

  useEffect(() => {
    if (!services) return;
    const fetchPastWorkouts = async () => {
      if (reloadKey === 0) setLoading(true);
      setError(null);
      try {
        const data = await services.workouts.listPast.execute({ userId, trainingPlanId });
        setPastWorkouts(data);
      } catch (err) {
        setError(err.message || 'Verlauf konnte nicht geladen werden.');
      } finally {
        setLoading(false);
      }
    };
    fetchPastWorkouts();
  }, [userId, trainingPlanId, services, reloadKey]);

  const planName = pastWorkouts[0]?.trainingPlanName;

  const renderItem = ({ item }) => {
    const setTotal = item.exercises.reduce((sum, ex) => sum + ex.exerciseSets.length, 0);
    return (
      <View style={styles.workout}>
        <View style={styles.workoutHead}>
          <Text style={typography.heading}>{formatDayHeading(item.startedAt)}</Text>
          <Text style={typography.muted}>
            {formatTime(item.startedAt)} Uhr, {setTotal === 1 ? '1 Satz' : `${setTotal} Sätze`}
          </Text>
        </View>

        {item.exercises.length > 0 ? (
          item.exercises.map((exercise, i) => (
            <View key={exercise.exerciseId} style={[styles.exercise, i > 0 && styles.exerciseDivider]}>
              <Text style={styles.exerciseName}>{exercise.exerciseName}</Text>
              <View style={styles.sets}>
                {exercise.exerciseSets.map((set) => (
                  <Text key={set.id} style={styles.set}>
                    {set.reps}
                    {Number(set.weight) > 0 ? (
                      <>
                        <Text style={styles.setTimes}> × </Text>
                        {formatKg(set.weight)}
                        <Text style={styles.setUnit}> kg</Text>
                      </>
                    ) : (
                      <Text style={styles.setUnit}> Wdh.</Text>
                    )}
                  </Text>
                ))}
              </View>
            </View>
          ))
        ) : (
          <Text style={[typography.muted, { paddingVertical: spacing.sm }]}>In diesem Workout wurden keine Sätze erfasst.</Text>
        )}
      </View>
    );
  };

  let empty = null;
  if (!services || loading) {
    empty = <SkeletonList rows={3} height={120} />;
  } else if (!error) {
    empty = (
      <EmptyState
        title="Noch keine Workouts"
        description="Starte ein Workout und erfasse Sätze. Danach siehst du sie hier."
        actionLabel="Zurück zum Plan"
        onAction={() => navigation.goBack()}
      />
    );
  }

  return (
    <FlatList
      style={styles.screen}
      data={loading ? [] : pastWorkouts}
      keyExtractor={(workout) => String(workout.id ?? workout.startedTrainingId)}
      renderItem={renderItem}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListHeaderComponent={
        <>
          <ScreenTitle title="Verlauf" subtitle={planName} accent={plate.color} />
          <Notice tone="error">{error}</Notice>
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
  workout: {
    backgroundColor: palette.paper,
    borderWidth: 1.5,
    borderColor: palette.rule,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  workoutHead: { gap: 2, paddingBottom: spacing.sm },
  exercise: { paddingVertical: spacing.sm, gap: 4 },
  exerciseDivider: { borderTopWidth: 1, borderTopColor: palette.rule },
  exerciseName: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: palette.iron },
  sets: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 2 },
  set: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: palette.iron },
  setTimes: { color: palette.slate },
  setUnit: { fontFamily: fonts.body, fontSize: 14, color: palette.slate },
});

export default PastWorkoutScreen;
