// Backend for login and sync. Override per build with EXPO_PUBLIC_API_URL.
export const backendUrl = (process.env.EXPO_PUBLIC_API_URL || 'https://backend-production-3ad2de80.up.railway.app').replace(/\/+$/, '');
