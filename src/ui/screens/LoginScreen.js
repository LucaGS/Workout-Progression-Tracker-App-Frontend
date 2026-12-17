import React, { useRef, useState } from 'react';
import AuthForm from '../components/AuthForm';
import { Field } from '../components/ui';
import { getSession, login } from '../../services/session';

const LoginScreen = ({ navigation }) => {
  const session = getSession();
  const [mail, setMail] = useState(session.user?.mail || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef(null);

  const submit = async () => {
    if (!mail.trim() || !password) {
      setError('Gib E-Mail und Passwort ein.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login({ mail, password });
      // The navigator switches to the app on its own once the session is signed in.
    } catch (err) {
      setError(err.message || 'Anmeldung fehlgeschlagen. Versuche es noch einmal.');
      setSubmitting(false);
    }
  };

  return (
    <AuthForm
      title="Anmelden"
      text="Melde dich mit deinem Konto an. Deine Pläne und Sätze werden danach im Hintergrund abgeglichen."
      notice={session.expired ? 'Deine Anmeldung ist abgelaufen. Änderungen, die noch nicht hochgeladen sind, bleiben erhalten.' : null}
      error={error}
      submitLabel="Anmelden"
      submitting={submitting}
      onSubmit={submit}
      switchLabel="Noch kein Konto? Registrieren"
      onSwitch={() => navigation.replace('Signup')}
    >
      <Field
        label="E-Mail"
        value={mail}
        onChangeText={setMail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        ref={passwordRef}
        label="Passwort"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
    </AuthForm>
  );
};

export default LoginScreen;
