import React, { useRef, useState } from 'react';
import AuthForm from '../components/AuthForm';
import { Field } from '../components/ui';
import { signup } from '../../services/session';

const MIN_PASSWORD = 6;

const SignupScreen = ({ navigation }) => {
  const [name, setName] = useState('');
  const [mail, setMail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const mailRef = useRef(null);
  const passwordRef = useRef(null);

  const submit = async () => {
    if (!name.trim() || !mail.trim() || !password) {
      setError('Gib Name, E-Mail und Passwort ein.');
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(`Das Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signup({ name, mail, password });
    } catch (err) {
      setError(err.message || 'Konto konnte nicht angelegt werden. Versuche es noch einmal.');
      setSubmitting(false);
    }
  };

  return (
    <AuthForm
      title="Konto erstellen"
      text="Mit dem Konto sind deine Pläne und Sätze gesichert und auf jedem Gerät da."
      error={error}
      submitLabel="Konto erstellen"
      submitting={submitting}
      onSubmit={submit}
      switchLabel="Schon ein Konto? Anmelden"
      onSwitch={() => navigation.replace('Login')}
    >
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => mailRef.current?.focus()}
      />
      <Field
        ref={mailRef}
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
        placeholder={`Mindestens ${MIN_PASSWORD} Zeichen`}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
    </AuthForm>
  );
};

export default SignupScreen;
