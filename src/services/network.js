import NetInfo from '@react-native-community/netinfo';

export const isOnline = async () => {
  try {
    const state = await NetInfo.fetch();
    // isConnected is null while unknown (e.g. right after start): try anyway.
    return state?.isConnected !== false;
  } catch (error) {
    // If NetInfo fails, be conservative and assume offline to prevent unintended sync calls.
    return false;
  }
};
