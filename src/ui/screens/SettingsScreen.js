import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { getOrCreateLocalUser, getUserById, updateUserCredentialsForSync, clearCurrentUser } from '../../repositories/usersRepository';
import { Button, Field, Notice, ScreenTitle, SectionLabel } from '../components/ui';
import { palette, spacing, typography } from '../theme';

const SettingsScreen = () => {
  const navigation = useNavigation();
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({ name: '', mail: '', password: '' });

  const loadProfile = async () => {
    const userId = await getOrCreateLocalUser();
    const user = await getUserById(userId);
    if (user) {
      setProfile({ name: user.name || '', mail: user.mail || '', password: '' });
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, []),
  );

  const update = (key) => (value) => {
    setStatus(null);
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const userId = await getOrCreateLocalUser();
      await updateUserCredentialsForSync({
        userId,
        name: profile.name,
        mail: profile.mail,
        password: profile.password,
      });
      setError(null);
      setStatus('Profil gespeichert.');
      setProfile((prev) => ({ ...prev, password: '' }));
    } catch (err) {
      setError(err.message || 'Profil nicht gespeichert. Versuche es noch einmal.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await clearCurrentUser();
    navigation.reset({
      index: 0,
      routes: [{ name: 'Welcome' }],
    });
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenTitle title="Einstellungen" />

        <View style={styles.section}>
          <SectionLabel>Profil</SectionLabel>
          <Text style={styles.helper}>Name und E-Mail werden nur auf diesem Gerät gespeichert.</Text>
          <Field label="Name" value={profile.name} onChangeText={update('name')} autoComplete="name" />
          <Field
            label="E-Mail"
            value={profile.mail}
            onChangeText={update('mail')}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <Field
            label="Passwort"
            placeholder="Leer lassen, um es nicht zu ändern"
            value={profile.password}
            onChangeText={update('password')}
            secureTextEntry
          />
          <Notice>{status}</Notice>
          <Notice tone="error">{error}</Notice>
          <Button label={saving ? 'Wird gespeichert' : 'Profil speichern'} onPress={handleSaveProfile} disabled={saving} />
        </View>

        <View style={[styles.section, styles.divider]}>
          <SectionLabel>Daten</SectionLabel>
          <Text style={styles.helper}>
            Die App läuft komplett offline. Es gibt keinen Online-Sync, deine Pläne und Sätze liegen nur auf diesem Gerät.
          </Text>
          <Button label="Abmelden" variant="secondary" onPress={handleLogout} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  section: { gap: spacing.md },
  divider: { marginTop: spacing.xl, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: palette.rule },
  helper: { ...typography.body, color: palette.slate, marginTop: -spacing.sm },
});

export default SettingsScreen;
