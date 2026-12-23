import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { setupNotificationHandler } from '../src/notifications';
import { supabase } from '../src/supabase';
import { useStore } from '../src/store';
import { useTheme } from '../src/useTheme';

setupNotificationHandler();

export default function RootLayout() {
  const hydrateFromRemote = useStore(s => s.hydrateFromRemote);
  const clearUserData = useStore(s => s.clearUserData);
  const setPasswordRecovery = useStore(s => s.setPasswordRecovery);
  const { colors, isDark } = useTheme();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      // A recovery link signs the user in with a real session. Flag it so the
      // router sends them to reset-password instead of straight into the app.
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      const userId = session?.user?.id ?? null;
      if (userId) {
        await hydrateFromRemote(userId);
      } else {
        clearUserData();
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="habit-modal"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
      </Stack>
    </>
  );
}
