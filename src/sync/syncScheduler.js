import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { syncNow, loadSyncStatus } from './syncEngine';
import { onLocalChange } from './changes';

const LOCAL_CHANGE_DELAY_MS = 1500;
const INTERVAL_MS = 60 * 1000;

let stopFns = [];

// Background sync while signed in: right away, shortly after each local change,
// when the app comes to the foreground, when the connection returns, and once a minute.
export const startBackgroundSync = () => {
  stopBackgroundSync();
  let debounce = null;
  let appState = AppState.currentState;
  let wasConnected = true;

  const offLocal = onLocalChange(() => {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => {
      debounce = null;
      syncNow();
    }, LOCAL_CHANGE_DELAY_MS);
  });

  const appSub = AppState.addEventListener('change', (next) => {
    if (appState.match(/inactive|background/) && next === 'active') syncNow();
    appState = next;
  });

  const offNet = NetInfo.addEventListener((net) => {
    const connected = Boolean(net?.isConnected);
    if (connected && !wasConnected) syncNow();
    wasConnected = connected;
  });

  const interval = setInterval(() => {
    if (AppState.currentState === 'active') syncNow();
  }, INTERVAL_MS);

  stopFns = [
    offLocal,
    () => appSub.remove(),
    () => offNet && offNet(),
    () => clearInterval(interval),
    () => debounce && clearTimeout(debounce),
  ];

  loadSyncStatus().catch(() => {});
  syncNow();
};

export const stopBackgroundSync = () => {
  stopFns.forEach((fn) => fn());
  stopFns = [];
};
