import Constants from 'expo-constants';

/**
 * Web app address. Set EXPO_PUBLIC_API_URL for a real server; in development the
 * address of the computer running `expo start` is used, on port 3000.
 */
export function apiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:3000` : 'http://localhost:3000';
}
