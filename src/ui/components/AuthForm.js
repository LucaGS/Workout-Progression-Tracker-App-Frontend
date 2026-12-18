import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Notice, TextAction } from './ui';
import { palette, spacing, typography } from '../theme';

// Shared frame for the login and signup screens.
const AuthForm = ({ title, text, notice, error, submitLabel, submitting, onSubmit, switchLabel, onSwitch, children }) => (
  <KeyboardAvoidingView
    style={styles.screen}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    keyboardVerticalOffset={90}
  >
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.copy}>
        <Text style={[typography.display, styles.title]} accessibilityRole="header">
          {title}
        </Text>
        {text ? <Text style={[typography.body, styles.text]}>{text}</Text> : null}
      </View>
      <Notice>{notice}</Notice>
      <View style={styles.fields}>{children}</View>
      <Notice tone="error">{error}</Notice>
      <Button label={submitting ? 'Einen Moment' : submitLabel} onPress={onSubmit} disabled={submitting} />
      <View style={styles.switchRow}>
        <TextAction label={switchLabel} onPress={onSwitch} />
      </View>
    </ScrollView>
  </KeyboardAvoidingView>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.chalk },
  content: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  copy: { gap: spacing.sm, marginBottom: spacing.lg },
  title: { fontSize: 40, lineHeight: 44 },
  text: { color: palette.slate, maxWidth: 360 },
  fields: { gap: spacing.md, marginBottom: spacing.lg },
  switchRow: { alignItems: 'center', marginTop: spacing.md },
});

export default AuthForm;
