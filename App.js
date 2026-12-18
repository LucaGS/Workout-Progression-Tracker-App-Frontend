import 'react-native-get-random-values';
import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Barlow_400Regular,
  Barlow_500Medium,
  Barlow_600SemiBold,
} from '@expo-google-fonts/barlow';
import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed';
import { palette, fonts } from './src/ui/theme';
import { createStackNavigator } from '@react-navigation/stack';
import 'react-native-gesture-handler';
import LoginScreen from './src/ui/screens/LoginScreen';
import SignupScreen from './src/ui/screens/SignupScreen';
import WelcomeScreen from './src/ui/screens/WelcomeScreen';
import TrainingPlanScreen from './src/ui/screens/TrainingPlanScreen';
import TrainingPlanViewScreen from './src/ui/screens/TrainingPlanViewScreen';
import WorkoutScreen from './src/ui/screens/WorkoutScreen';
import PastWorkoutScreen from './src/ui/screens/PastWorkoutScreen';
import PastExcercisesScreen from './src/ui/screens/PastExcerciseScreen';
import SettingsScreen from './src/ui/screens/SettingsScreen';
import WorkoutSummaryScreen from './src/ui/screens/WorkoutSummaryScreen';
import ProgressScreen from './src/ui/screens/ProgressScreen';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from './src/infrastructure/db/connection';
import { restoreSession, subscribeSession, getSession } from './src/services/session';
import { configureSync } from './src/sync/syncEngine';
import { startBackgroundSync, stopBackgroundSync } from './src/sync/syncScheduler';

configureSync({ newId: uuidv4 });

const Stack = createStackNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: palette.chalk,
    card: palette.chalk,
    text: palette.iron,
    border: 'transparent',
    primary: palette.iron,
  },
};

const screenOptions = {
  title: '',
  headerStyle: { backgroundColor: palette.chalk, elevation: 0, shadowOpacity: 0, borderBottomWidth: 0 },
  headerTintColor: palette.iron,
  headerTitleStyle: { fontFamily: fonts.display, fontSize: 20 },
  headerBackTitle: 'Zurück',
  headerBackTitleStyle: { fontFamily: fonts.bodyMedium },
  cardStyle: { backgroundColor: palette.chalk, flex: 1 },
};

const App = () => {
  const [fontsLoaded] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });
  const [dbReady, setDbReady] = useState(false);
  const [session, setSession] = useState(getSession());

  useEffect(() => {
    const unsubscribe = subscribeSession(setSession);
    const initialize = async () => {
      await getDb();
      setDbReady(true);
      await restoreSession();
    };
    initialize();
    return unsubscribe;
  }, []);

  // A user account is required. Once signed in, everything runs on the local
  // SQLite cache and changes are synced with the backend in the background.
  const signedIn = session.status === 'signedIn';
  useEffect(() => {
    if (!signedIn) return undefined;
    startBackgroundSync();
    return stopBackgroundSync;
  }, [signedIn, session.user?.id]);

  if (!dbReady || session.status === 'loading' || !fontsLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.chalk }}>
        <ActivityIndicator color={palette.iron} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style="dark" />
      <Stack.Navigator screenOptions={screenOptions}>
        {signedIn ? (
          <>
            <Stack.Screen name="TrainingPlanViewScreen" component={TrainingPlanViewScreen} />
            <Stack.Screen name="TrainingPlanScreen" component={TrainingPlanScreen} />
            <Stack.Screen name="WorkoutScreen" component={WorkoutScreen} />
            <Stack.Screen name="PastWorkoutScreen" component={PastWorkoutScreen} />
            <Stack.Screen name="PastExcercisesScreen" component={PastExcercisesScreen} />
            <Stack.Screen
              name="WorkoutSummaryScreen"
              component={WorkoutSummaryScreen}
              options={{ headerLeft: () => null, gestureEnabled: false }}
            />
            <Stack.Screen name="Progress" component={ProgressScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
          </>
        ) : (
          <>
            {session.expired ? null : (
              <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
            )}
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default App;
