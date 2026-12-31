import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createApi,
  createFeatureApi,
  createMoreApi,
  createGuideApi,
  type Api,
  type ApiConfig,
  type Me,
} from './api-core';
import { apiBaseUrl } from './config';
import { useI18n } from './i18n';
import { createFlightsApi } from './flights-api';
import { createTransitApi } from './transit-api';
import { createPlanApi } from './plan-api';
import { createTravelMapApi } from './travel-map-api';
import { createBestTimeApi } from './best-time-api';
import { createDiscountCodeApi } from './discount-codes-api';
import { createTipsApi } from './tips-api';
import { createExpenseApi } from './expenses-api';
import {
  checkUser,
  cleanupPacks,
  listPacks,
  loadPack,
  localDay,
  needsRefresh,
  refreshDuePacks,
  refreshPack,
  removePack,
  savePack,
  startMode,
  wipePacks,
  PackSaveError,
  type OfflinePack,
  type PackEntry,
  type RefreshResult,
  type RefreshTrigger,
} from './offline-pack';
import { packStore } from './offline-store';
import { enablePush, existingPushToken, type PushResult } from './push';
import { secureStorage } from './secure-storage';

const DEV_TOKEN_KEY = 'devToken';
const GUEST_PASSPORT_KEY = 'guestPassport';

type AuthMode = 'dev' | 'supabase' | 'none';

interface Session {
  api: Api;
  features: ReturnType<typeof createFeatureApi>;
  more: ReturnType<typeof createMoreApi>;
  guide: ReturnType<typeof createGuideApi>;
  /** Trip expense split (ledgers, invites). */
  expenses: ReturnType<typeof createExpenseApi>;
  /** Endirim kodları. */
  discountCodes: ReturnType<typeof createDiscountCodeApi>;
  tips: ReturnType<typeof createTipsApi>;
  /** "Ən ucuz vaxt" outlook + AI explanation. */
  bestTime: ReturnType<typeof createBestTimeApi>;
  /** Səyahət xəritəm. */
  travelMap: ReturnType<typeof createTravelMapApi>;
  /** Canlı uçuş bildirişləri. */
  flights: ReturnType<typeof createFlightsApi>;
  /** Gün-gün plan. */
  plan: ReturnType<typeof createPlanApi>;
  /** Tranzit viza yoxlaması. */
  transit: ReturnType<typeof createTransitApi>;
  /** Absolute link to a page of the website, e.g. webUrl('/buddy/verify'). */
  webUrl: (path: string, locale: string) => string;
  /** This phone's push token once registered with the server. */
  pushToken: string | null;
  turnOnPush: () => Promise<PushResult['status']>;
  config: ApiConfig | null;
  configError: unknown;
  authMode: AuthMode;
  me: Me | null;
  ready: boolean;
  /** Passport used for lists: the profile's, or the guest choice (AZ by default). */
  passport: string;
  setGuestPassport: (code: string) => void;
  reload: () => void;
  devSignIn: (email: string) => Promise<void>;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Deletes the account on the server, then clears the session on this phone. */
  deleteAccount: (confirm: string) => Promise<void>;
  setMe: (me: Me) => void;
  /**
   * The network failed at start (config or me) on a phone: the app shows the offline banner
   * and the saved packs instead of looking signed out.
   */
  offline: boolean;
  /** Set once the offline banner was announced, cleared when the network returns. */
  offlineAnnounced: { current: boolean };
  /** Offline packs on this phone (empty on web builds, where the feature is hidden). */
  packs: PackEntry[];
  packsSupported: boolean;
  /** Trip ids whose pack is being fetched right now. */
  packBusy: string[];
  /** One-line notice after a refresh removed a pack (trip deleted). */
  packNotice: 'tripDeleted' | null;
  clearPackNotice: () => void;
  offlinePacks: {
    /** Downloads and stores the pack ("Oflayn saxla" / "İndi yenilə"). */
    save: (tripId: string) => Promise<'saved' | 'tooLarge' | 'ended' | 'error'>;
    /** Silent refresh when a pack exists and the rules allow it. */
    refresh: (tripId: string, trigger: RefreshTrigger) => Promise<RefreshResult | null>;
    remove: (tripId: string) => Promise<void>;
    load: (tripId: string) => Promise<OfflinePack | null>;
  };
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const supabase = useRef<SupabaseClient | null>(null);
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [configError, setConfigError] = useState<unknown>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [guestPassport, setGuestPassportState] = useState('AZ');
  const [attempt, setAttempt] = useState(0);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [packs, setPacks] = useState<PackEntry[]>([]);
  const [packBusy, setPackBusy] = useState<string[]>([]);
  const [packNotice, setPackNotice] = useState<'tripDeleted' | null>(null);
  const packAttempts = useRef(new Map<string, number>());
  const offlineAnnounced = useRef(false);
  // A new offline period is announced again.
  useEffect(() => {
    if (!offline) offlineAnnounced.current = false;
  }, [offline]);
  const { locale } = useI18n();
  // Packs are built in the UI language; a language change shows up on the next refresh.
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const api = useMemo(
    () =>
      createApi({
        baseUrl: apiBaseUrl(),
        getToken: async () => {
          if (supabase.current) {
            const { data } = await supabase.current.auth.getSession();
            return data.session?.access_token ?? null;
          }
          return SecureStore.getItemAsync(DEV_TOKEN_KEY);
        },
      }),
    [],
  );

  const features = useMemo(() => createFeatureApi(api.raw), [api]);
  const more = useMemo(() => createMoreApi(api.raw), [api]);
  const guide = useMemo(() => createGuideApi(api.raw), [api]);
  const expenses = useMemo(() => createExpenseApi(api.raw), [api]);
  const discountCodes = useMemo(() => createDiscountCodeApi(api.raw), [api]);
  const tips = useMemo(() => createTipsApi(api.raw), [api]);
  const bestTime = useMemo(() => createBestTimeApi(api.raw), [api]);
  const travelMap = useMemo(() => createTravelMapApi(api), [api]);
  const flights = useMemo(() => createFlightsApi(api), [api]);
  const plan = useMemo(() => createPlanApi(api), [api]);
  const transit = useMemo(() => createTransitApi(api), [api]);

  const reloadPacks = useCallback(async () => {
    if (packStore) setPacks(await listPacks(packStore).catch(() => []));
  }, []);

  const fetchPack = useCallback(
    (tripId: string) => more.tripPack(tripId, localeRef.current),
    [more],
  );

  /** Store result → screen state (a removed pack shows a one-line notice). */
  const afterRefresh = useCallback(
    async (results: Iterable<RefreshResult>) => {
      const list = [...results];
      if (list.includes('removed')) setPackNotice('tripDeleted');
      if (list.includes('signedOut')) setMe(null);
      await reloadPacks();
    },
    [reloadPacks],
  );

  /** App start / foreground: packs older than 6 h, at most 5, one after another. */
  const refreshDue = useCallback(async () => {
    if (!packStore) return;
    const r = await refreshDuePacks(packStore, fetchPack, new Date(), packAttempts.current).catch(
      () => new Map<string, RefreshResult>(),
    );
    await afterRefresh(r.values());
  }, [fetchPack, afterRefresh]);

  /** Signed in online: packs of another account are wiped, old trips cleaned up, then refreshed. */
  const syncPacks = useCallback(
    async (user: Me) => {
      if (!packStore) return;
      if (user.offlineKey) await checkUser(packStore, user.offlineKey).catch(() => false);
      await cleanupPacks(packStore, localDay(new Date())).catch(() => []);
      await reloadPacks();
      void refreshDue();
    },
    [reloadPacks, refreshDue],
  );

  const loadMe = useCallback(async (): Promise<unknown> => {
    try {
      const user = await api.me();
      setMe(user);
      setOffline(false);
      void syncPacks(user);
      // Re-register a token granted earlier, so a reinstall or new account keeps notifications.
      const token = await existingPushToken();
      if (token) {
        await features.registerDevice(token).catch(() => undefined);
        setPushToken(token);
      }
      return null;
    } catch (e) {
      setMe(null);
      return e;
    }
  }, [api, features, syncPacks]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setReady(false);
      setConfigError(null);
      const saved = await SecureStore.getItemAsync(GUEST_PASSPORT_KEY).catch(() => null);
      if (saved && !cancelled) setGuestPassportState(saved);
      await reloadPacks();
      let cfgError: unknown = null;
      let meError: unknown = null;
      try {
        const cfg = await api.config();
        if (cancelled) return;
        setConfig(cfg);
        if (cfg.auth.mode === 'supabase' && 'url' in cfg.auth && !supabase.current) {
          supabase.current = createClient(cfg.auth.url, cfg.auth.publishableKey, {
            auth: {
              storage: secureStorage,
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: false,
            },
          });
        }
        meError = await loadMe();
      } catch (e) {
        cfgError = e;
        if (!cancelled) setConfigError(e);
      } finally {
        if (!cancelled) {
          const mode = startMode({
            configError: cfgError,
            meError,
            packsSupported: packStore !== null,
          });
          setOffline(mode === 'offline');
          // An online start that ends signed out leaves no packs on the phone.
          if (mode === 'signedOut' && packStore) await wipePacks(packStore).catch(() => undefined);
          if (mode === 'signedOut') await reloadPacks();
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, loadMe, attempt, reloadPacks]);

  // Back in the foreground: retry the network when offline, else refresh old packs.
  const state = useRef({ offline, signedIn: false });
  state.current = { offline, signedIn: me !== null };
  useEffect(() => {
    if (!packStore) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      if (state.current.offline) setAttempt((n) => n + 1);
      else if (state.current.signedIn) void refreshDue();
    });
    return () => sub.remove();
  }, [refreshDue]);

  const offlinePacks = useMemo<Session['offlinePacks']>(() => {
    const busy = async <T,>(tripId: string, fn: () => Promise<T>) => {
      setPackBusy((b) => [...b, tripId]);
      try {
        return await fn();
      } finally {
        setPackBusy((b) => b.filter((x) => x !== tripId));
        await reloadPacks();
      }
    };
    return {
      save: async (tripId) => {
        if (!packStore) return 'error';
        const store = packStore;
        return busy(tripId, async () => {
          try {
            await savePack(store, await fetchPack(tripId));
            return 'saved' as const;
          } catch (e) {
            if (e instanceof PackSaveError && e.code === 'pack_too_large') return 'tooLarge';
            const status = (e as { status?: number }).status;
            if (status === 413) return 'tooLarge';
            if (status === 409) return 'ended';
            return 'error';
          }
        });
      },
      refresh: async (tripId, trigger) => {
        if (!packStore) return null;
        const store = packStore;
        const entry = (await listPacks(store)).find((p) => p.tripId === tripId);
        if (!entry || !needsRefresh(entry, new Date(), trigger, packAttempts.current.get(tripId)))
          return null;
        packAttempts.current.set(tripId, Date.now());
        const r = await busy(tripId, () => refreshPack(store, tripId, fetchPack));
        await afterRefresh([r]);
        return r;
      },
      remove: async (tripId) => {
        if (packStore) await removePack(packStore, tripId).catch(() => false);
        await reloadPacks();
      },
      load: async (tripId) => (packStore ? loadPack(packStore, tripId).catch(() => null) : null),
    };
  }, [fetchPack, reloadPacks, afterRefresh]);

  const authMode: AuthMode =
    config?.auth.mode === 'dev' ? 'dev' : supabase.current ? 'supabase' : 'none';

  const value = useMemo<Session>(
    () => ({
      api,
      features,
      more,
      guide,
      expenses,
      discountCodes,
      tips,
      bestTime,
      travelMap,
      flights,
      plan,
      transit,
      webUrl: (path, locale) => `${apiBaseUrl()}/${locale}${path}`,
      pushToken,
      turnOnPush: async () => {
        const r = await enablePush();
        if (r.status !== 'granted') return r.status;
        try {
          await features.registerDevice(r.token);
          setPushToken(r.token);
          return 'granted';
        } catch {
          return 'error';
        }
      },
      config,
      configError,
      authMode,
      me,
      ready,
      passport: me?.passportCountryCode ?? guestPassport,
      setGuestPassport: (code) => {
        setGuestPassportState(code);
        SecureStore.setItemAsync(GUEST_PASSPORT_KEY, code).catch(() => undefined);
      },
      reload: () => setAttempt((n) => n + 1),
      devSignIn: async (email) => {
        const { token } = await api.devSignIn(email);
        await SecureStore.setItemAsync(DEV_TOKEN_KEY, token);
        await loadMe();
      },
      sendCode: async (email) => {
        if (!supabase.current) throw new Error('not_configured');
        const { error } = await supabase.current.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: true },
        });
        if (error) throw error;
      },
      verifyCode: async (email, code) => {
        if (!supabase.current) throw new Error('not_configured');
        const { error } = await supabase.current.auth.verifyOtp({
          email,
          token: code,
          type: 'email',
        });
        if (error) throw error;
        await loadMe();
      },
      signOut: async () => {
        // Offline packs never outlive the session on this phone.
        if (packStore) await wipePacks(packStore).catch(() => undefined);
        setPacks([]);
        if (pushToken) await features.unregisterDevice(pushToken).catch(() => undefined);
        setPushToken(null);
        await supabase.current?.auth.signOut().catch(() => undefined);
        await SecureStore.deleteItemAsync(DEV_TOKEN_KEY).catch(() => undefined);
        setMe(null);
      },
      deleteAccount: async (confirm) => {
        await api.deleteMe(confirm);
        if (packStore) await wipePacks(packStore).catch(() => undefined);
        setPacks([]);
        // The server removed this phone's push registration together with the account.
        setPushToken(null);
        await supabase.current?.auth.signOut().catch(() => undefined);
        await SecureStore.deleteItemAsync(DEV_TOKEN_KEY).catch(() => undefined);
        setMe(null);
      },
      setMe,
      offline,
      offlineAnnounced,
      packs,
      packsSupported: packStore !== null,
      packBusy,
      packNotice,
      clearPackNotice: () => setPackNotice(null),
      offlinePacks,
    }),
    [
      api,
      features,
      more,
      guide,
      expenses,
      discountCodes,
      tips,
      bestTime,
      travelMap,
      flights,
      plan,
      transit,
      pushToken,
      config,
      configError,
      authMode,
      me,
      ready,
      guestPassport,
      loadMe,
      offline,
      packs,
      packBusy,
      packNotice,
      offlinePacks,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
