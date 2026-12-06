import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '@/constants/theme';
import { AuthProvider } from '@/lib/auth';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.ink, fontWeight: '700' },
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          headerBackTitle: 'Назад',
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ title: 'Ваш профиль', headerBackVisible: false }} />
        <Stack.Screen name="new-order" options={{ title: 'Новая заявка', presentation: 'modal' }} />
        <Stack.Screen name="order/[id]" options={{ title: 'Заявка' }} />
        <Stack.Screen name="chat/[orderId]" options={{ title: 'Чат' }} />
        <Stack.Screen name="report/[orderId]" options={{ title: 'Отчёт о проверке' }} />
        <Stack.Screen name="mechanic/[id]" options={{ title: 'Механик' }} />
      </Stack>
    </AuthProvider>
  );
}
