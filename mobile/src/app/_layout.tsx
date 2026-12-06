import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from '@/lib/auth';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: '#1E5EFF',
          headerTitleStyle: { color: '#111418' },
          contentStyle: { backgroundColor: '#FFFFFF' },
          headerBackTitle: 'Назад',
        }}>
        <Stack.Screen name="index" options={{ title: 'Car Check' }} />
        <Stack.Screen name="sign-in" options={{ title: 'Вход', headerBackVisible: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ title: 'Ваш профиль', headerBackVisible: false }}
        />
        <Stack.Screen name="new-order" options={{ title: 'Новая заявка' }} />
      </Stack>
    </AuthProvider>
  );
}
