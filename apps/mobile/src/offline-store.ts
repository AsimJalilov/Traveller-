import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { PackStore } from './offline-pack';

/**
 * Offline packs live only in the iOS Keychain / Android Keystore-encrypted storage, readable
 * while the phone is unlocked, never in backups or on another device. Chunking is done in
 * `offline-pack.ts`; values here stay under SecureStore's ~2 KB guidance.
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** Null on web builds of the app: the feature is hidden there. */
export const packStore: PackStore | null =
  Platform.OS === 'web'
    ? null
    : {
        get: (key) => SecureStore.getItemAsync(key, OPTIONS),
        set: (key, value) => SecureStore.setItemAsync(key, value, OPTIONS),
        remove: (key) => SecureStore.deleteItemAsync(key, OPTIONS),
      };
