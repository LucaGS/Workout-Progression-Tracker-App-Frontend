import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, ScrollView, Alert } from 'react-native';
import { getSession, logout } from '../../services/session';
import { countPendingChanges, getSyncStatus, subscribeSyncStatus, syncNow } from '../../sync/syncEngine';
import { Button, Notice, ScreenTitle, SectionLabel } from '../components/ui';
import { formatDateTime } from '../../utils/dates';
import { palette, spacing, typography } from '../theme';

const describeSync = (sync) => {
  if (sync.running) return 'Wird gerade abgeglichen …';
  const pending =
    sync.pendingCount === 1
      ? '1 Änderung wartet auf den Upload.'
      : sync.pendingCount > 1
        ? `${sync.pendingCount} Änderungen warten auf den Upload.`
        : 'Alles ist hochgeladen.';
  if (sync.offline) return `Keine Verbindung. ${pending} Sie werden gesendet, sobald du wieder online bist.`;
  const last = sync.lastSyncedAt ? `Zuletzt abgeglichen: ${formatDateTime(sync.lastSyncedAt)}.` : 'Noch nicht abgeglichen.';
  return `${last} ${pending}`;
};

const SettingsScreen = () => {
  const { user } = getSession();
  const [sync, setSync] = useState(getSyncStatus());
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => subscribeSyncStatus(setSync), []);

  const doLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      setLoggingOut(false);
      Alert.alert('Abmelden fehlgeschlagen', err.message || 'Versuche es noch einmal.');
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await syncNow();
    const pending = await countPendingChanges();
    setLoggingOut(false);
    if (pending === 0) {
      doLogout();
      return;
    }
    Alert.alert(
      'Nicht alles hochgeladen',
      `${pending === 1 ? '1 Änderung ist' : `${pending} Änderungen sind`} noch nicht auf dem Server. Beim Abmelden werden die Daten von diesem Gerät gelöscht und diese Änderungen gehen verloren.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Trotzdem abmelden', style: 'destructive', onPress: doLogout },
      ],
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenTitle title="Einstellungen" />

      <View style={styles.section}>
        <SectionLabel>Konto</SectionLabel>
        <Text style={typography.body}>{user?.name || '–'}</Text>
        <Text style={styles.helper}>{user?.mail || ''}</Text>
      </View>

      <View style={[styles.section, styles.divider]}>
        <SectionLabel>Synchronisierung</SectionLabel>
        <Text style={styles.helper}>
          Alles wird auf diesem Gerät gespeichert und funktioniert auch ohne Netz. Änderungen werden im Hintergrund mit
          deinem Konto abgeglichen.
        </Text>
        <Text style={typography.body} accessibilityLiveRegion="polite">
          {describeSync(sync)}
        </Text>
        <Notice tone="error">{sync.lastError}</Notice>
        <Button label="Jetzt abgleichen" variant="secondary" onPress={() => syncNow()} disabled={sync.running} />
      </View>

      <View style={[styles.section, styles.divider]}>
        <Button
          label={loggingOut ? 'Einen Moment' : 'Abmelden'}
          variant="danger"
          onPress={handleLogout}
          disabled={loggingOut}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  section: { gap: spacing.md },
  divider: { marginTop: spacing.xl, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: palette.rule },
  helper: { ...typography.body, color: palette.slate },
});

export default SettingsScreen;
