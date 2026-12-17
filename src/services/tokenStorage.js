import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keychain/Keystore on devices; SecureStore does not exist on web.
const useSecureStore = Platform.OS !== 'web';

export const readSecret = async (key) =>
  useSecureStore ? SecureStore.getItemAsync(key) : AsyncStorage.getItem(key);

export const writeSecret = async (key, value) =>
  useSecureStore ? SecureStore.setItemAsync(key, value) : AsyncStorage.setItem(key, value);

export const deleteSecret = async (key) =>
  useSecureStore ? SecureStore.deleteItemAsync(key) : AsyncStorage.removeItem(key);
