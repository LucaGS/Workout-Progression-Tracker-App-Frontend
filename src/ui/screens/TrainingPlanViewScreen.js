import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import EmptyState from '../components/EmptyState';
import SkeletonList from '../components/SkeletonList';
import { Button, Field, Notice, PlateEdge, ScreenTitle, TextAction, sheetRow } from '../components/ui';
import { palette, spacing, typography, plateFor } from '../theme';
import { useServices } from '../../app/useServices';
import { getCurrentUserId } from '../../services/session';
import { useRemoteChanges } from '../../sync/useRemoteChanges';
import ProgressTeaser from '../progress/ProgressTeaser';

const TrainingPlanViewScreen = ({ route, navigation }) => {
  const [userId, setUserId] = useState(getCurrentUserId());
  const [trainingPlans, setTrainingPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  const [newPlanName, setNewPlanName] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [progress, setProgress] = useState(null);
  const services = useServices();

  const loadUserId = async () => {
    const storedUserId = getCurrentUserId();
    setUserId(storedUserId);
    return storedUserId;
  };

  const fetchTrainingPlans = async ({ silent = false } = {}) => {
    if (!services) return;
    const id = userId || (await loadUserId());
    if (!id) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const plans = await services.trainingPlans.list.execute(id);
      setTrainingPlans(plans);
      services.progress.overview
        .execute({ userId: id })
        .then(setProgress)
        .catch(() => {});
    } catch (loadError) {
      setError(loadError.message || 'Trainingspläne konnten nicht geladen werden. Starte die App neu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (services) {
      fetchTrainingPlans();
    }
  }, [userId, services]);

  useFocusEffect(
    useCallback(() => {
      fetchTrainingPlans();
    }, [userId, services]),
  );

  useRemoteChanges(() => fetchTrainingPlans({ silent: true }));

  const openPlan = (trainingPlan, plateIndex) => {
    setStatus(null);
    navigation.navigate('TrainingPlanScreen', {
      trainingplanid: trainingPlan.id,
      trainingplanname: trainingPlan.name,
      plateIndex,
      userId,
    });
  };

  const addTrainingPlan = async () => {
    if (!newPlanName.trim()) {
      Alert.alert('Name fehlt', 'Gib dem Plan einen Namen, zum Beispiel „Push“ oder „Ganzkörper A“.');
      return;
    }

    try {
      const ensuredUserId = userId || (await loadUserId());
      if (!ensuredUserId) {
        Alert.alert('Nicht angemeldet', 'Melde dich erneut an.');
        return;
      }
      const name = newPlanName.trim();
      await services.trainingPlans.create.execute({ userId: ensuredUserId, name });
      await fetchTrainingPlans();
      setNewPlanName('');
      setShowInput(false);
      setStatus(`„${name}“ angelegt.`);
    } catch (createError) {
      Alert.alert('Plan nicht angelegt', createError.message || 'Versuche es noch einmal.');
    }
  };

  const deleteTrainingPlan = (plan) => {
    Alert.alert(
      `„${plan.name}“ löschen?`,
      'Der Plan verschwindet aus der Liste. Deine erfassten Sätze bleiben gespeichert.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: async () => {
            try {
              await services.trainingPlans.remove.execute(plan.id);
              await fetchTrainingPlans();
              setStatus(`„${plan.name}“ gelöscht.`);
            } catch (deleteError) {
              Alert.alert('Plan nicht gelöscht', deleteError.message || 'Versuche es noch einmal.');
            }
          },
        },
      ],
    );
  };

  const count = trainingPlans.length;
  const subtitle = loading || !services ? ' ' : count === 1 ? '1 Plan' : `${count} Pläne`;

  const header = (
    <>
      <ScreenTitle
        title="Trainingspläne"
        subtitle={subtitle}
        right={<TextAction label="Einstellungen" onPress={() => navigation.navigate('Settings')} />}
      />
      <Notice>{status}</Notice>
      <Notice tone="error">{error}</Notice>
      {progress && progress.totalWorkouts > 0 ? (
        <ProgressTeaser summary={progress} onPress={() => navigation.navigate('Progress', { userId })} />
      ) : null}
    </>
  );

  const renderPlan = ({ item, index }) => {
    const plate = plateFor(index);
    return (
      <View style={[sheetRow(index, trainingPlans.length), styles.row]}>
        <Pressable
          onPress={() => openPlan(item, index)}
          accessibilityRole="button"
          accessibilityHint="Öffnet den Plan"
          style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}
        >
          <PlateEdge color={plate.color} />
          <Text style={styles.planName} numberOfLines={2}>
            {item.name}
          </Text>
        </Pressable>
        <TextAction
          label="Löschen"
          tone="muted"
          accessibilityLabel={`${item.name} löschen`}
          onPress={() => deleteTrainingPlan(item)}
        />
      </View>
    );
  };

  let body;
  if (!services || loading) {
    body = <SkeletonList rows={4} height={64} />;
  } else if (count === 0) {
    body = (
      <EmptyState
        title="Noch kein Trainingsplan"
        description="Ein Plan bündelt deine Übungen. Leg einen an und starte dein erstes Workout."
      />
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
        data={body ? [] : trainingPlans}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderPlan}
        ListHeaderComponent={header}
        ListEmptyComponent={body}
        contentContainerStyle={styles.content}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        extraData={status}
      />

      <View style={styles.dock}>
        {showInput ? (
          <View style={{ gap: spacing.sm }}>
            <Field
              label="Name des Plans"
              placeholder="z. B. Push, Pull, Beine"
              value={newPlanName}
              onChangeText={setNewPlanName}
              onSubmitEditing={addTrainingPlan}
              returnKeyType="done"
              autoFocus
            />
            <View style={styles.dockRow}>
              <Button
                label="Abbrechen"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => {
                  setShowInput(false);
                  setNewPlanName('');
                }}
              />
              <Button label="Plan anlegen" style={{ flex: 2 }} onPress={addTrainingPlan} />
            </View>
          </View>
        ) : (
          <Button label="Neuer Plan" onPress={() => setShowInput(true)} disabled={!services} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingRight: spacing.md,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    minHeight: 76,
  },
  planName: { ...typography.heading, flex: 1 },
  dock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: palette.rule,
    backgroundColor: palette.chalk,
  },
  dockRow: { flexDirection: 'row', gap: spacing.sm },
});

export default TrainingPlanViewScreen;
