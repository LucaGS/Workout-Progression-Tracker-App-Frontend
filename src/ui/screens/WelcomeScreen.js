import React from 'react';
import IntroLayout from '../components/IntroLayout';

const WelcomeScreen = ({ navigation }) => (
  <IntroLayout
    title="Dein Trainingslog"
    text="Pläne anlegen, Sätze eintragen, Fortschritt sehen. Alles bleibt auf diesem Gerät, auch ohne Netz."
    actionLabel="Loslegen"
    onAction={() => navigation.navigate('TrainingPlanViewScreen')}
  />
);

export default WelcomeScreen;
