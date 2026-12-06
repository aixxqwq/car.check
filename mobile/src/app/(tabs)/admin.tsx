import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { LiveMap, type MapPoint } from '@/components/live-map';
import { MechanicCard } from '@/components/mechanic-card';
import { Badge, Button, Card, EmptyState, Icon, Screen, Section, Segmented } from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { notify } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import {
  ACTIVE_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  type Complaint,
  type LocationPoint,
  type MechanicCard as Mechanic,
  type Order,
} from '@/lib/types';
import { useRealtime } from '@/lib/use-realtime';

type Tab = 'map' | 'mechanics' | 'complaints';

export default function AdminTab() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<Tab>('map');
  if (profile?.role !== 'admin') {
    return (
      <Screen>
        <EmptyState icon="lock-closed" title="Только для администратора" />
      </Screen>
    );
  }
  return (
    <Screen>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'map', label: 'Карта' },
          { value: 'mechanics', label: 'Механики' },
          { value: 'complaints', label: 'Жалобы' },
        ]}
      />
      {tab === 'map' ? <LiveOrders /> : tab === 'mechanics' ? <Mechanics /> : <Complaints />}
    </Screen>
  );
}

// ---------------- Живая карта ----------------

function LiveOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [locations, setLocations] = useState<Record<string, LocationPoint>>({});

  const load = useCallback(async () => {
    const { data } = await supabase.from('orders').select('*').in('status', ACTIVE_STATUSES).order('scheduled_at');
    const list = (data as Order[]) ?? [];
    const ids = list.map((o) => o.id);
    const map: Record<string, LocationPoint> = {};
    if (ids.length) {
      const { data: locs } = await supabase.from('latest_locations').select('*').in('order_id', ids);
      for (const l of (locs as LocationPoint[]) ?? []) map[l.order_id] = l;
    }
    setOrders(list);
    setLocations(map);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRealtime(
    'admin-live',
    [{ table: 'orders' }, { table: 'locations', event: 'INSERT' }],
    (payload) => {
      if (payload.table === 'locations') {
        const loc = payload.new as unknown as LocationPoint;
        setLocations((prev) => ({ ...prev, [loc.order_id]: loc }));
      } else {
        load();
      }
    },
  );

  const points: MapPoint[] = [];
  for (const o of orders) {
    points.push({ id: `car-${o.id}`, latitude: o.lat, longitude: o.lng, title: o.car_title, description: o.address, color: colors.primary });
    const loc = locations[o.id];
    if (loc && ['on_the_way', 'arrived'].includes(o.status)) {
      points.push({
        id: `mech-${o.id}`,
        latitude: loc.lat,
        longitude: loc.lng,
        title: `Механик · ${o.car_title}`,
        description: ORDER_STATUS_LABELS[o.status],
        color: colors.accent,
      });
    }
  }

  return (
    <>
      <LiveMap points={points} height={320} />
      <View style={styles.legend}>
        <Legend color={colors.primary} label="Машина" />
        <Legend color={colors.accent} label="Механик в пути" />
      </View>
      <Section title={`Заказы в работе · ${orders.length}`}>
        {orders.length === 0 ? <EmptyState icon="map-outline" title="Сейчас нет активных заказов" /> : null}
        {orders.map((o) => {
          const loc = locations[o.id];
          return (
            <Card key={o.id} onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })}>
              <View style={styles.rowBetween}>
                <Text style={[type.heading, styles.flex]} numberOfLines={1}>
                  {o.car_title}
                </Text>
                <Badge label={ORDER_STATUS_LABELS[o.status]} tone={ORDER_STATUS_TONES[o.status]} />
              </View>
              <Text style={type.small} numberOfLines={1}>
                {o.city}, {o.address}
              </Text>
              {loc ? (
                <Text style={type.small}>
                  Геопозиция механика: {new Date(loc.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                </Text>
              ) : null}
            </Card>
          );
        })}
      </Section>
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

// ---------------- Механики ----------------

function Mechanics() {
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [filter, setFilter] = useState<'pending' | 'verified'>('pending');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('mechanic_cards').select('*').order('created_at', { ascending: false });
    setMechanics((data as Mechanic[]) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const list = mechanics.filter((m) => (filter === 'verified' ? m.verified : !m.verified));

  return (
    <>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'pending', label: `Ждут проверки · ${mechanics.filter((m) => !m.verified).length}` },
          { value: 'verified', label: 'Проверены' },
        ]}
      />
      {list.length === 0 ? <EmptyState icon="people-outline" title="Здесь пусто" /> : null}
      {list.map((m) => (
        <View key={m.id} style={styles.mechanicItem}>
          <MechanicCard mechanic={m} />
          <Button
            compact
            variant={m.verified ? 'danger' : 'success'}
            icon={m.verified ? 'close-circle' : 'shield-checkmark'}
            title={m.verified ? 'Снять проверку' : 'Подтвердить механика'}
            loading={busy === m.id}
            onPress={async () => {
              setBusy(m.id);
              try {
                await api.setMechanicVerified(m.id, !m.verified);
                await load();
              } catch (e) {
                notify('Ошибка', (e as Error).message);
              } finally {
                setBusy(null);
              }
            }}
          />
        </View>
      ))}
    </>
  );
}

// ---------------- Жалобы и SOS ----------------

function Complaints() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [authors, setAuthors] = useState<Record<string, { full_name: string; phone: string; role: string }>>({});
  const [showResolved, setShowResolved] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('complaints').select('*').order('created_at', { ascending: false }).limit(200);
    const list = (data as Complaint[]) ?? [];
    const ids = Array.from(new Set(list.map((c) => c.author_id)));
    const map: Record<string, { full_name: string; phone: string; role: string }> = {};
    if (ids.length) {
      const { data: people } = await supabase.from('profiles').select('id, full_name, phone, role').in('id', ids);
      for (const p of (people as { id: string; full_name: string; phone: string; role: string }[]) ?? []) map[p.id] = p;
    }
    setComplaints(list);
    setAuthors(map);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const list = complaints
    .filter((c) => (showResolved ? true : c.status === 'open'))
    .sort((a, b) => (a.kind === 'sos' ? -1 : 0) - (b.kind === 'sos' ? -1 : 0));

  return (
    <>
      <Button
        compact
        variant="ghost"
        title={showResolved ? 'Скрыть решённые' : 'Показать решённые'}
        onPress={() => setShowResolved(!showResolved)}
      />
      {list.length === 0 ? <EmptyState icon="happy-outline" title="Открытых жалоб нет" /> : null}
      {list.map((c) => {
        const author = authors[c.author_id];
        return (
          <Card key={c.id} style={c.kind === 'sos' && c.status === 'open' ? styles.sosCard : undefined}>
            <View style={styles.rowBetween}>
              <Badge
                label={c.kind === 'sos' ? 'SOS' : 'Жалоба'}
                tone={c.kind === 'sos' ? 'danger' : 'warning'}
                icon={c.kind === 'sos' ? 'alert-circle' : 'flag'}
              />
              <Text style={type.small}>{new Date(c.created_at).toLocaleString('ru-RU')}</Text>
            </View>
            {c.body ? <Text style={type.body}>{c.body}</Text> : null}
            <Text style={type.small}>
              {author ? `${author.full_name} (${author.role === 'mechanic' ? 'механик' : 'покупатель'}), ${author.phone}` : '—'}
            </Text>
            <View style={styles.actions}>
              {author?.phone ? (
                <Button compact variant="secondary" icon="call" title="Позвонить" onPress={() => Linking.openURL(`tel:${author.phone}`)} />
              ) : null}
              {c.lat != null && c.lng != null ? (
                <Button
                  compact
                  variant="secondary"
                  icon="location"
                  title="На карте"
                  onPress={() => Linking.openURL(`https://maps.google.com/?q=${c.lat},${c.lng}`)}
                />
              ) : null}
              {c.order_id ? (
                <Button
                  compact
                  variant="secondary"
                  icon="document-text"
                  title="Заказ"
                  onPress={() => router.push({ pathname: '/order/[id]', params: { id: c.order_id! } })}
                />
              ) : null}
            </View>
            {c.status === 'open' ? (
              <Button
                compact
                variant="success"
                icon="checkmark"
                title="Отметить решённой"
                onPress={async () => {
                  try {
                    await api.resolveComplaint(c.id);
                    load();
                  } catch (e) {
                    notify('Ошибка', (e as Error).message);
                  }
                }}
              />
            ) : (
              <View style={styles.resolved}>
                <Icon name="checkmark-circle" size={16} color={colors.success} />
                <Text style={type.small}>Решено</Text>
              </View>
            )}
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  legend: { flexDirection: 'row', gap: space.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  mechanicItem: { gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  sosCard: { borderColor: colors.danger, borderWidth: 2 },
  resolved: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
