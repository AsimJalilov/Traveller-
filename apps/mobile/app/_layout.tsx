import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { appRouteForUrl } from '@/api-core';
import { I18nProvider, useI18n } from '@/i18n';
import { OfflineBanner } from '@/offline-banner';
import { SessionProvider } from '@/session';
import { colors, isDark, semantic } from '@/theme';

/** Tapping a notification opens the matching screen (alerts, reminders, checklists, trips). */
function useNotificationLinks() {
  const router = useRouter();
  useEffect(() => {
    const open = (r: Notifications.NotificationResponse | null) => {
      const route = appRouteForUrl(r?.notification.request.content.data?.url);
      if (route) router.push(route as never);
    };
    void Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);
}

function Screens() {
  const { t, scheme } = useI18n();
  useNotificationLinks();
  // Navigation chrome (tab bar, headers, cards) in the same light / dark roles as the screens.
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    dark: isDark(),
    colors: {
      ...base.colors,
      primary: semantic.tint,
      background: colors.bg,
      card: colors.card,
      text: semantic.label,
      border: semantic.separator,
    },
  };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        // Offline banner under the header of every screen (the tabs add their own).
        screenLayout={({ children, route }) =>
          route.name === '(tabs)' ? (
            children
          ) : (
            <View style={{ flex: 1 }}>
              <OfflineBanner />
              {children}
            </View>
          )
        }
        screenOptions={{
          headerTintColor: colors.brand,
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: colors.bg },
          headerBackTitle: t.mobile.tabs.explore,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="country/[slug]" options={{ title: '' }} />
        <Stack.Screen name="profile" options={{ title: t.mobile.tabs.profile }} />
        <Stack.Screen name="calendar" options={{ title: t.calendar.title }} />
        <Stack.Screen name="passport" options={{ title: t.passportValidity.title }} />
        <Stack.Screen name="travel-map" options={{ title: t.travelMap.title }} />
        <Stack.Screen name="reminders/index" options={{ title: t.mobile.reminders.myReminders }} />
        <Stack.Screen name="reminders/new" options={{ title: t.reminders.newTitle }} />
        <Stack.Screen name="holidays/index" options={{ title: t.holidays.title }} />
        <Stack.Screen name="holidays/[id]" options={{ title: t.holidays.title }} />
        <Stack.Screen name="trips/[id]" options={{ title: t.trips.title }} />
        <Stack.Screen name="trips/offline/[id]" options={{ title: t.offlinePack.title }} />
        <Stack.Screen name="trips/[id]/expenses" options={{ title: t.expenses.title }} />
        <Stack.Screen name="expenses/join" options={{ title: t.expenses.join.codeTitle }} />
        <Stack.Screen name="claims/index" options={{ title: t.mobile.menu.claims }} />
        <Stack.Screen name="claims/[id]" options={{ title: t.claim.list.title }} />
        <Stack.Screen name="discount-codes/index" options={{ title: t.discountCodes.title }} />
        <Stack.Screen name="discount-codes/[id]" options={{ title: t.discountCodes.title }} />
        <Stack.Screen
          name="discount-codes/new"
          options={{ title: t.discountCodes.form.title, presentation: 'modal' }}
        />
        <Stack.Screen name="discount-codes/mine" options={{ title: t.discountCodes.mine }} />
        <Stack.Screen name="tips/index" options={{ title: t.tips.title }} />
        <Stack.Screen name="tips/[id]" options={{ title: t.tips.title }} />
        <Stack.Screen
          name="tips/new"
          options={{ title: t.tips.form.title, presentation: 'modal' }}
        />
        <Stack.Screen name="tips/mine" options={{ title: t.tips.mine.title }} />
        <Stack.Screen name="buddy/index" options={{ title: t.mobile.menu.buddy }} />
        <Stack.Screen name="buddy/plans/[id]" options={{ title: t.mobile.menu.buddy }} />
        <Stack.Screen name="buddy/plans/[id]/expenses" options={{ title: t.expenses.title }} />
        <Stack.Screen name="buddy/new" options={{ title: t.buddy.form.title }} />
        <Stack.Screen name="buddy/chat/[id]" options={{ title: t.buddy.chat.title }} />
        <Stack.Screen name="buddy/members/[id]" options={{ title: t.mobile.menu.buddy }} />
        <Stack.Screen
          name="sign-in"
          options={{ title: t.mobile.signIn.title, presentation: 'modal' }}
        />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <Screens />
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
