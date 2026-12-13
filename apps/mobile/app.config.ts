import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * App config. Values that differ per machine or release come from the environment, never from
 * this file:
 * - EAS_PROJECT_ID: optional override of the expo.dev project id below.
 * - EXPO_PUBLIC_API_URL: the web app's https address; required for preview and store builds.
 * - APP_VARIANT: "development" | "preview" | "production" (set by eas.json profiles) so test
 *   builds can sit next to the store app on one phone.
 */
const variant = process.env.APP_VARIANT ?? 'development';
const isStoreBuild = variant === 'production';
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';

if (variant !== 'development' && !/^https:\/\//.test(apiUrl)) {
  throw new Error(
    `EXPO_PUBLIC_API_URL must be an https address for "${variant}" builds (set it with eas env:create).`,
  );
}

const baseId = 'com.travelapp.mobile';
const appId = isStoreBuild ? baseId : `${baseId}.${variant}`;
const name = isStoreBuild ? 'TravelApp' : `TravelApp (${variant})`;
/** expo.dev project (not a secret); EAS_PROJECT_ID can point a fork at another project. */
const projectId = process.env.EAS_PROJECT_ID || '75dcaf91-9212-44e8-bf37-b5e212771fa6';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name,
  slug: 'travelapp',
  scheme: 'travelapp',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    ['expo-notifications', { color: '#0866d4' }],
  ],
  experiments: { typedRoutes: false },
  ios: {
    bundleIdentifier: appId,
    supportsTablet: true,
    infoPlist: {
      // Only standard HTTPS/TLS is used, which is exempt from export documentation.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: appId,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0866d4' },
    // Only what the app uses: internet (default) and notifications (added by expo-notifications).
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
  extra: {
    ...(projectId ? { eas: { projectId } } : {}),
  },
});
