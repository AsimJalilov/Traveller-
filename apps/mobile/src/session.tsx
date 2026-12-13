import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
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
import { createApi, type Api, type ApiConfig, type Me } from './api-core';
import { apiBaseUrl } from './config';
import { secureStorage } from './secure-storage';

const DEV_TOKEN_KEY = 'devToken';
const GUEST_PASSPORT_KEY = 'guestPassport';

type AuthMode = 'dev' | 'supabase' | 'none';

interface Session {
  api: Api;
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
  setMe: (me: Me) => void;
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

  const loadMe = useCallback(async () => {
    try {
      setMe(await api.me());
    } catch {
      setMe(null);
    }
  }, [api]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setReady(false);
      setConfigError(null);
      const saved = await SecureStore.getItemAsync(GUEST_PASSPORT_KEY).catch(() => null);
      if (saved && !cancelled) setGuestPassportState(saved);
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
        await loadMe();
      } catch (e) {
        if (!cancelled) setConfigError(e);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, loadMe, attempt]);

  const authMode: AuthMode =
    config?.auth.mode === 'dev' ? 'dev' : supabase.current ? 'supabase' : 'none';

  const value = useMemo<Session>(
    () => ({
      api,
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
        await supabase.current?.auth.signOut().catch(() => undefined);
        await SecureStore.deleteItemAsync(DEV_TOKEN_KEY).catch(() => undefined);
        setMe(null);
      },
      setMe,
    }),
    [api, config, configError, authMode, me, ready, guestPassport, loadMe],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
