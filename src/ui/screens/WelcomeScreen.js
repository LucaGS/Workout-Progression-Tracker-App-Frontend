import React from 'react';
import IntroLayout from '../components/IntroLayout';

const WelcomeScreen = ({ navigation }) => (
  <IntroLayout
    title="Dein Trainingslog"
    text="Pläne anlegen, Sätze eintragen, Fortschritt sehen. Mit deinem Konto sind deine Daten auf jedem Gerät da, und eingetragen wird auch ohne Netz."
    actionLabel="Anmelden"
    onAction={() => navigation.navigate('Login')}
    secondaryLabel="Konto erstellen"
    onSecondary={() => navigation.navigate('Signup')}
  />
);

export default WelcomeScreen;
