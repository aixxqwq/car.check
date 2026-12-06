import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { OrderCard } from '@/components/order-card';
import { Badge, Button, EmptyState, ErrorText, Segmented, formatPrice } from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ACTIVE_STATUSES, type Offer, type Order } from '@/lib/types';
import { useRealtime } from '@/lib/use-realtime';

export default function OrdersTab() {
  const { profile } = useAuth();
  if (!profile) return null;
  if (profile.role === 'mechanic') return <MechanicOrders />;
  if (profile.role === 'admin') return <AdminOrders />;
  return <CustomerOrders />;
}

// ---------------- Заказчик ----------------

function CustomerOrders() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [pendingCounts, setPendingCounts] = useState<Record<string, number>>({});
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
    if (loadError) {
      setRefreshing(false);
      setError('Не удалось загрузить заявки.');
      return;
    }
    const list = (data as Order[]) ?? [];
    const ids = list.filter((o) => o.status === 'has_offers').map((o) => o.id);
    const counts: Record<string, number> = {};
    if (ids.length) {
      const { data: offers } = await supabase.from('offers').select('order_id').in('order_id', ids).eq('status', 'pending');
      for (const o of (offers as { order_id: string }[]) ?? []) counts[o.order_id] = (counts[o.order_id] ?? 0) + 1;
    }
    setError('');
    setOrders(list);
    setPendingCounts(counts);
    setRefreshing(false);
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRealtime('customer-orders', [{ table: 'orders', filter: `customer_id=eq.${profile?.id}` }, { table: 'offers' }], load, !!profile);

  return (
    <FlatList
      data={orders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>Покупаете машину?</Text>
            <Text style={styles.heroText}>Механик приедет и проверит её до сделки. Цену предлагаете вы.</Text>
            <Button title="Вызвать механика" icon="add-circle" onPress={() => router.push('/new-order')} />
          </View>
          <ErrorText>{error}</ErrorText>
        </View>
      }
      ListEmptyComponent={
        refreshing ? undefined : (
          <EmptyState icon="document-text-outline" title="Заявок пока нет" text="Создайте первую — механики вашего города увидят её и предложат цену." />
        )
      }
      renderItem={({ item }) => (
        <OrderCard
          order={item}
          highlight={pendingCounts[item.id] ? `${pendingCounts[item.id]} ${plural(pendingCounts[item.id])}` : undefined}
        />
      )}
    />
  );
}

function plural(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'отклик';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'отклика';
  return 'откликов';
}

// ---------------- Механик ----------------

type MechanicTab = 'new' | 'mine';

function MechanicOrders() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<MechanicTab>('new');
  const [feed, setFeed] = useState<Order[]>([]);
  const [mine, setMine] = useState<Order[]>([]);
  const [myOffers, setMyOffers] = useState<Record<string, Offer>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    setRefreshing(true);
    const [feedRes, mineRes, offersRes] = await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('city', profile.city)
        .in('status', ['new', 'has_offers'])
        .order('scheduled_at', { ascending: true }),
      supabase.from('orders').select('*').eq('mechanic_id', profile.id).order('scheduled_at', { ascending: false }),
      supabase.from('offers').select('*').eq('mechanic_id', profile.id),
    ]);
    setRefreshing(false);
    if (feedRes.error || mineRes.error) {
      setError('Не удалось загрузить заказы.');
      return;
    }
    const offersMap: Record<string, Offer> = {};
    for (const o of (offersRes.data as Offer[]) ?? []) offersMap[o.order_id] = o;
    setError('');
    setFeed((feedRes.data as Order[]) ?? []);
    setMine((mineRes.data as Order[]) ?? []);
    setMyOffers(offersMap);
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRealtime('mechanic-orders', [{ table: 'orders' }, { table: 'offers', filter: `mechanic_id=eq.${profile?.id}` }], load, !!profile);

  const data = tab === 'new' ? feed : mine;
  const activeCount = mine.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;

  return (
    <FlatList
      data={data}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Segmented<MechanicTab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'new', label: `Новые · ${feed.length}` },
              { value: 'mine', label: `Мои${activeCount ? ` · ${activeCount}` : ''}` },
            ]}
          />
          {tab === 'new' ? <Text style={type.small}>Заявки в городе {profile?.city}. Откликнитесь со своей ценой.</Text> : null}
          <ErrorText>{error}</ErrorText>
        </View>
      }
      ListEmptyComponent={
        refreshing ? undefined : tab === 'new' ? (
          <EmptyState icon="search-outline" title="Новых заявок нет" text="Как только покупатель в вашем городе создаст заявку, она появится здесь." />
        ) : (
          <EmptyState icon="briefcase-outline" title="Пока нет заказов" text="Откликайтесь на заявки — когда покупатель выберет вас, заказ появится здесь." />
        )
      }
      renderItem={({ item }) => {
        const offer = myOffers[item.id];
        const invited = item.invited_mechanic_id === profile?.id;
        return (
          <OrderCard
            order={item}
            highlight={invited && tab === 'new' ? 'Вас пригласили' : undefined}
            footer={
              tab === 'new' && offer ? (
                <View style={styles.offerRow}>
                  <Badge
                    label={
                      offer.status === 'pending'
                        ? `Ваш отклик: ${formatPrice(offer.price)}`
                        : offer.status === 'rejected'
                          ? 'Покупатель отклонил отклик'
                          : 'Отклик отозван'
                    }
                    tone={offer.status === 'pending' ? 'primary' : 'neutral'}
                  />
                </View>
              ) : null
            }
          />
        );
      }}
    />
  );
}

// ---------------- Админ ----------------

type AdminTab = 'active' | 'open' | 'all';

function AdminOrders() {
  const [tab, setTab] = useState<AdminTab>('active');
  const [orders, setOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200);
    setOrders((data as Order[]) ?? []);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRealtime('admin-orders', [{ table: 'orders' }], load);

  const filtered = orders.filter((o) =>
    tab === 'active' ? ACTIVE_STATUSES.includes(o.status) : tab === 'open' ? ['new', 'has_offers'].includes(o.status) : true,
  );

  return (
    <FlatList
      data={filtered}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
      ListHeaderComponent={
        <Segmented<AdminTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'active', label: 'В работе' },
            { value: 'open', label: 'Ищут механика' },
            { value: 'all', label: 'Все' },
          ]}
        />
      }
      ListEmptyComponent={refreshing ? undefined : <EmptyState icon="file-tray-outline" title="Здесь пусто" />}
      renderItem={({ item }) => <OrderCard order={item} />}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.md, paddingBottom: 40 },
  header: { gap: space.md, marginBottom: space.xs },
  hero: {
    backgroundColor: colors.navy,
    borderRadius: 22,
    padding: space.xl,
    gap: space.md,
  },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroText: { fontSize: 15, color: 'rgba(255,255,255,0.75)', lineHeight: 21 },
  offerRow: { marginTop: space.xs },
});
