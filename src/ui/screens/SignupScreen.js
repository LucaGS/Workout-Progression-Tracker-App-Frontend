import React from 'react';
import IntroLayout from '../components/IntroLayout';

const SignupScreen = ({ navigation }) => (
  <IntroLayout
    title="Kein Konto nötig"
    text="Die App läuft komplett offline. Deine Daten bleiben auf diesem Gerät."
    actionLabel="Zu den Trainingsplänen"
    onAction={() => navigation.navigate('TrainingPlanViewScreen')}
  />
);

export default SignupScreen;
