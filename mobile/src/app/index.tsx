import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Button, palette } from '@/components/form';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { ORDER_STATUS_LABELS, type Order } from '@/lib/types';

export default function HomeScreen() {
  const { loading, session, profile } = useAuth();

  if (!isSupabaseConfigured) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Supabase не подключён</Text>
        <Text style={styles.muted}>
          Создайте файл .env.local в папке mobile с EXPO_PUBLIC_SUPABASE_URL и
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, затем перезапустите приложение.
        </Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={palette.primary} />
      </View>
    );
  }

  if (!session) return <Redirect href="/sign-in" />;
  if (!profile) return <Redirect href="/onboarding" />;

  return profile.role === 'mechanic' ? <MechanicHome /> : <CustomerHome />;
}

function CustomerHome() {
  const { profile, signOut } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    setRefreshing(true);
    const { data, error: loadError } = await supabase
      .from('orders')
      .select('*')
      .eq('customer_id', profile.id)
      .order('created_at', { ascending: false });
    setRefreshing(false);
    if (loadError) {
      setError('Не удалось загрузить заявки.');
      return;
    }
    setError('');
    setOrders((data as Order[]) ?? []);
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <FlatList
      data={orders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.title}>Здравствуйте, {profile?.full_name}!</Text>
          <Button title="+ Вызвать механика" onPress={() => router.push('/new-order')} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.sectionTitle}>Мои заявки</Text>
        </View>
      }
      ListEmptyComponent={
        refreshing ? undefined : (
          <Text style={styles.muted}>
            Заявок пока нет. Нажмите «Вызвать механика», чтобы создать первую.
          </Text>
        )
      }
      renderItem={({ item }) => <OrderCard order={item} />}
      ListFooterComponent={<Button variant="link" title="Выйти" onPress={signOut} />}
    />
  );
}

function OrderCard({ order }: { order: Order }) {
  const date = new Date(order.scheduled_at);
  return (
    <View style={styles.card}>
      <View style={styles.cardRow}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {order.car_title}
        </Text>
        <Text style={styles.price}>{order.price.toLocaleString('ru-RU')} ₸</Text>
      </View>
      <Text style={styles.muted} numberOfLines={1}>
        {order.address}
      </Text>
      <Text style={styles.muted}>
        {date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })},{' '}
        {date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
      </Text>
      <Text style={styles.status}>{ORDER_STATUS_LABELS[order.status]}</Text>
    </View>
  );
}

function MechanicHome() {
  const { profile, signOut } = useAuth();
  return (
    <View style={styles.center}>
      <Text style={styles.title}>Профиль механика создан</Text>
      <Text style={styles.muted}>
        Город: {profile?.city}. Лента заявок появится на следующем этапе — здесь вы будете видеть
        заявки своего города и предлагать цену.
      </Text>
      <Button variant="link" title="Выйти" onPress={signOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, padding: 24, gap: 12, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 20, gap: 12 },
  header: { gap: 16, marginBottom: 4 },
  title: { fontSize: 22, fontWeight: '800', color: palette.text, textAlign: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: palette.text, marginTop: 8 },
  muted: { fontSize: 14, color: palette.muted, lineHeight: 20, textAlign: 'left' },
  error: { color: palette.danger },
  card: { padding: 16, borderRadius: 14, backgroundColor: palette.surface, gap: 4 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: palette.text },
  price: { fontSize: 16, fontWeight: '700', color: palette.text },
  status: { marginTop: 6, fontSize: 13, fontWeight: '600', color: palette.primary },
});
