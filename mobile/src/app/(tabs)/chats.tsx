import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Avatar, Badge, Card, EmptyState, Icon } from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { Message, Order } from '@/lib/types';
import { useRealtime } from '@/lib/use-realtime';

const CHAT_STATUSES = ['assigned', 'on_the_way', 'arrived', 'inspecting', 'report_ready', 'completed'];

type ChatItem = { order: Order; last: Message | null; flagged: number };

export default function ChatsTab() {
  const { profile } = useAuth();
  const [items, setItems] = useState<ChatItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    setRefreshing(true);
    let query = supabase.from('orders').select('*').in('status', CHAT_STATUSES).not('mechanic_id', 'is', null);
    if (profile.role === 'customer') query = query.eq('customer_id', profile.id);
    if (profile.role === 'mechanic') query = query.eq('mechanic_id', profile.id);
    const { data: orders } = await query.order('updated_at', { ascending: false }).limit(100);
    const list = (orders as Order[]) ?? [];
    const ids = list.map((o) => o.id);
    const lastByOrder: Record<string, Message> = {};
    const flaggedByOrder: Record<string, number> = {};
    if (ids.length) {
      const { data: messages } = await supabase
        .from('messages')
        .select('*')
        .in('order_id', ids)
        .order('created_at', { ascending: false })
        .limit(500);
      for (const m of (messages as Message[]) ?? []) {
        if (!lastByOrder[m.order_id]) lastByOrder[m.order_id] = m;
        if (m.flagged) flaggedByOrder[m.order_id] = (flaggedByOrder[m.order_id] ?? 0) + 1;
      }
    }
    const result = list
      .map((order) => ({ order, last: lastByOrder[order.id] ?? null, flagged: flaggedByOrder[order.id] ?? 0 }))
      .sort((a, b) => (b.last?.created_at ?? b.order.updated_at).localeCompare(a.last?.created_at ?? a.order.updated_at));
    setItems(result);
    setRefreshing(false);
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRealtime('chats-list', [{ table: 'messages', event: 'INSERT' }], load, !!profile);

  return (
    <FlatList
      data={items}
      keyExtractor={(i) => i.order.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
      ListHeaderComponent={
        profile?.role === 'admin' ? (
          <Text style={type.small}>Все переписки по заказам. Пометка «номер» — в сообщении пытались передать телефон.</Text>
        ) : undefined
      }
      ListEmptyComponent={
        refreshing ? undefined : (
          <EmptyState
            icon="chatbubbles-outline"
            title="Чатов пока нет"
            text="Чат открывается, когда покупатель выбирает механика для заказа."
          />
        )
      }
      renderItem={({ item }) => (
        <Card onPress={() => router.push({ pathname: '/chat/[orderId]', params: { orderId: item.order.id } })}>
          <View style={styles.row}>
            <Avatar name={item.order.car_title} size={44} />
            <View style={styles.flex}>
              <View style={styles.titleRow}>
                <Text style={[type.heading, styles.flex]} numberOfLines={1}>
                  {item.order.car_title}
                </Text>
                {item.last ? (
                  <Text style={type.small}>
                    {new Date(item.last.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                ) : null}
              </View>
              <Text style={type.small} numberOfLines={1}>
                {item.last ? (item.last.sender_id === profile?.id ? `Вы: ${item.last.body}` : item.last.body) : 'Сообщений пока нет'}
              </Text>
            </View>
            {item.flagged && profile?.role === 'admin' ? <Badge label={`номер · ${item.flagged}`} tone="danger" /> : null}
            <Icon name="chevron-forward" size={18} color={colors.muted} />
          </View>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.md, paddingBottom: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
