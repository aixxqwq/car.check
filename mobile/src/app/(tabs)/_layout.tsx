import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { Text, View } from 'react-native';

import { Loading, type IconName } from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

function tabIcon(name: IconName) {
  return function TabBarIcon({ color, size }: { color: unknown; size: number }) {
    return <Ionicons name={name} size={size} color={typeof color === 'string' ? color : colors.muted} />;
  };
}

export default function TabsLayout() {
  const { loading, session, profile } = useAuth();

  if (!isSupabaseConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: space.xl, gap: space.sm }}>
        <Text style={type.title}>Supabase не подключён</Text>
        <Text style={type.small}>
          Создайте файл .env.local в папке mobile с EXPO_PUBLIC_SUPABASE_URL и
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, затем перезапустите приложение.
        </Text>
      </View>
    );
  }
  if (loading) return <Loading />;
  if (!session) return <Redirect href="/sign-in" />;
  if (!profile) return <Redirect href="/onboarding" />;

  const role = profile.role;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.ink, fontWeight: '800', fontSize: 20 },
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: role === 'mechanic' ? 'Заказы' : role === 'admin' ? 'Все заявки' : 'Мои заявки',
          tabBarLabel: 'Заявки',
          tabBarIcon: tabIcon('document-text'),
        }}
      />
      <Tabs.Screen
        name="mechanics"
        options={{
          title: 'Механики',
          href: role === 'mechanic' ? null : undefined,
          tabBarIcon: tabIcon('construct'),
        }}
      />
      <Tabs.Screen name="chats" options={{ title: 'Чаты', tabBarIcon: tabIcon('chatbubbles') }} />
      <Tabs.Screen
        name="admin"
        options={{
          title: 'Админ',
          href: role === 'admin' ? undefined : null,
          tabBarIcon: tabIcon('shield-checkmark'),
        }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Профиль', tabBarIcon: tabIcon('person-circle') }} />
    </Tabs>
  );
}
