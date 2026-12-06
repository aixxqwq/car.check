import * as Location from 'expo-location';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { LiveMap, type MapPoint } from '@/components/live-map';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  Divider,
  ErrorText,
  Field,
  Icon,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  Stars,
  formatDateTime,
  formatPrice,
} from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirmAction, notify } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import {
  ACTIVE_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  type LocationPoint,
  type MechanicCard,
  type Offer,
  type Order,
  type OrderStatus,
  type Review,
} from '@/lib/types';
import { useLocationSharing } from '@/lib/use-location-sharing';
import { useRealtime } from '@/lib/use-realtime';

const TIMELINE: OrderStatus[] = ['assigned', 'on_the_way', 'arrived', 'inspecting', 'report_ready', 'completed'];
const CUSTOMER_CANCEL_REASONS = ['Машину уже продали', 'Передумал(а) покупать', 'Не устраивает время', 'Механик не отвечает'];
const MECHANIC_CANCEL_REASONS = ['Не успеваю к этому времени', 'Не могу найти машину', 'Продавец не вышел на связь'];

type Contact = { full_name: string; phone: string; role: string } | null;

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [mechanics, setMechanics] = useState<Record<string, MechanicCard>>({});
  const [contact, setContact] = useState<Contact>(null);
  const [location, setLocation] = useState<LocationPoint | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [hasReport, setHasReport] = useState(false);
  const [adminNames, setAdminNames] = useState<Record<string, { full_name: string; phone: string }>>({});
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const { data: orderData, error: orderError } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
    if (orderError || !orderData) {
      setLoaded(true);
      setError('Заявка не найдена или уже недоступна.');
      setOrder(null);
      return;
    }
    const o = orderData as Order;
    const [offersRes, locRes, reviewRes, reportRes] = await Promise.all([
      supabase.from('offers').select('*').eq('order_id', id).order('created_at'),
      supabase.from('latest_locations').select('*').eq('order_id', id).maybeSingle(),
      supabase.from('reviews').select('*').eq('order_id', id).maybeSingle(),
      supabase.from('reports').select('order_id').eq('order_id', id).maybeSingle(),
    ]);
    const offerList = (offersRes.data as Offer[]) ?? [];
    const mechanicIds = Array.from(new Set([...offerList.map((x) => x.mechanic_id), o.mechanic_id].filter(Boolean))) as string[];
    const cards: Record<string, MechanicCard> = {};
    if (mechanicIds.length) {
      const { data: cardData } = await supabase.from('mechanic_cards').select('*').in('id', mechanicIds);
      for (const c of (cardData as MechanicCard[]) ?? []) cards[c.id] = c;
    }
    let contactData: Contact = null;
    if (ACTIVE_STATUSES.includes(o.status) && profile?.role !== 'admin') {
      contactData = await api.getContact(o.id).catch(() => null);
    }
    if (profile?.role === 'admin') {
      const ids = [o.customer_id, o.mechanic_id].filter(Boolean) as string[];
      const { data: people } = await supabase.from('profiles').select('id, full_name, phone').in('id', ids);
      const map: Record<string, { full_name: string; phone: string }> = {};
      for (const p of (people as { id: string; full_name: string; phone: string }[]) ?? []) map[p.id] = p;
      setAdminNames(map);
    }
    setOrder(o);
    setOffers(offerList);
    setMechanics(cards);
    setContact(contactData);
    setLocation((locRes.data as LocationPoint | null) ?? null);
    setReview((reviewRes.data as Review | null) ?? null);
    setHasReport(!!reportRes.data);
    setError('');
    setLoaded(true);
  }, [id, profile?.role]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useRealtime(
    `order-${id}`,
    [
      { table: 'orders', filter: `id=eq.${id}` },
      { table: 'offers', filter: `order_id=eq.${id}` },
      { table: 'locations', filter: `order_id=eq.${id}`, event: 'INSERT' },
    ],
    (payload) => {
      if (payload.table === 'locations') {
        setLocation(payload.new as unknown as LocationPoint);
      } else {
        load();
      }
    },
    !!id,
  );

  const isMechanic = !!order && order.mechanic_id === profile?.id;
  const sharingActive = isMechanic && (order?.status === 'on_the_way' || order?.status === 'arrived');
  const { sharing, error: sharingError } = useLocationSharing(id ?? '', profile?.id, sharingActive);

  if (!loaded) return <Loading />;
  if (!order || !profile) {
    return (
      <Screen>
        <ErrorText>{error || 'Заявка не найдена.'}</ErrorText>
      </Screen>
    );
  }

  const role = profile.role;
  const isCustomer = order.customer_id === profile.id;
  const assignedMechanic = order.mechanic_id ? mechanics[order.mechanic_id] : undefined;
  const showTracking = ['on_the_way', 'arrived'].includes(order.status);

  const points: MapPoint[] = [
    { id: 'car', latitude: order.lat, longitude: order.lng, title: 'Машина', description: order.address, color: colors.primary },
  ];
  if (showTracking && location) {
    points.push({
      id: 'mechanic',
      latitude: location.lat,
      longitude: location.lng,
      title: 'Механик',
      description: `Обновлено ${new Date(location.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`,
      color: colors.accent,
    });
  }

  return (
    <Screen>
      {/* ---------- Шапка ---------- */}
      <Card>
        <View style={styles.badges}>
          <Badge label={ORDER_STATUS_LABELS[order.status]} tone={ORDER_STATUS_TONES[order.status]} />
          {order.invited_mechanic_id && role !== 'customer' ? <Badge label="Приглашение" tone="accent" icon="flash" /> : null}
        </View>
        <Text style={type.title}>{order.car_title}</Text>
        <Row icon="cash-outline" label={order.final_price ? 'Цена заказа' : 'Цена покупателя'} value={formatPrice(order.final_price ?? order.price)} />
        <Row icon="calendar-outline" label="Когда" value={formatDateTime(order.scheduled_at)} />
        <Row icon="location-outline" label="Адрес" value={order.address} />
        {order.comment ? <Row icon="chatbox-ellipses-outline" label="Комментарий" value={order.comment} /> : null}
        {order.listing_url ? (
          <Button variant="ghost" compact icon="open-outline" title="Открыть объявление" onPress={() => Linking.openURL(order.listing_url!)} />
        ) : null}
        {order.status === 'cancelled' && order.cancel_reason ? (
          <Notice tone="warning">Причина отмены: {order.cancel_reason}</Notice>
        ) : null}
        {order.status === 'new' && order.cancel_reason && order.cancelled_by && order.cancelled_by !== order.customer_id ? (
          <Notice tone="warning">Механик отказался: {order.cancel_reason}. Заявка снова открыта для откликов.</Notice>
        ) : null}
      </Card>

      {/* ---------- Прогресс ---------- */}
      {TIMELINE.includes(order.status) ? <Timeline status={order.status} /> : null}

      {/* ---------- Карта ---------- */}
      <Section title={showTracking ? 'Где механик' : 'Где машина'}>
        <LiveMap points={points} />
        {showTracking && !location && !isMechanic ? (
          <Text style={type.small}>Ждём первую геопозицию механика…</Text>
        ) : null}
        {isMechanic && sharingActive ? (
          <Notice tone={sharing ? 'success' : 'warning'}>
            {sharingError || (sharing ? 'Ваша геопозиция передаётся покупателю. Не закрывайте приложение.' : 'Включаем геолокацию…')}
          </Notice>
        ) : null}
      </Section>

      {/* ---------- Заказчик: отклики ---------- */}
      {isCustomer && ['new', 'has_offers'].includes(order.status) ? (
        <CustomerOffers order={order} offers={offers} mechanics={mechanics} onChanged={load} />
      ) : null}

      {/* ---------- Механик: откликнуться ---------- */}
      {role === 'mechanic' && !isMechanic && ['new', 'has_offers'].includes(order.status) ? (
        <MechanicOfferForm order={order} myOffer={offers.find((x) => x.mechanic_id === profile.id)} onChanged={load} />
      ) : null}

      {/* ---------- Назначенный механик / покупатель ---------- */}
      {order.mechanic_id && (isCustomer || isMechanic) && order.status !== 'cancelled' ? (
        <Section title={isCustomer ? 'Ваш механик' : 'Покупатель'}>
          <Card>
            <View style={styles.personRow}>
              <Avatar name={contact?.full_name ?? assignedMechanic?.full_name ?? '?'} />
              <View style={styles.flex}>
                <Text style={type.heading}>{contact?.full_name ?? assignedMechanic?.full_name ?? '—'}</Text>
                {isCustomer && assignedMechanic ? (
                  <View style={styles.inline}>
                    <Stars value={Number(assignedMechanic.rating_avg)} />
                    <Text style={type.small}>{assignedMechanic.reviews_count} отзывов</Text>
                  </View>
                ) : null}
              </View>
              {isCustomer && assignedMechanic ? (
                <Button
                  compact
                  variant="ghost"
                  title="Профиль"
                  onPress={() => router.push({ pathname: '/mechanic/[id]', params: { id: assignedMechanic.id } })}
                />
              ) : null}
            </View>
            <View style={styles.actions}>
              {contact?.phone ? (
                <View style={styles.flex}>
                  <Button icon="call" title="Позвонить" variant="secondary" onPress={() => Linking.openURL(`tel:${contact.phone}`)} />
                </View>
              ) : null}
              <View style={styles.flex}>
                <Button
                  icon="chatbubbles"
                  title="Чат"
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/chat/[orderId]', params: { orderId: order.id } })}
                />
              </View>
            </View>
          </Card>
        </Section>
      ) : null}

      {/* ---------- Механик: шаги ---------- */}
      {isMechanic ? <MechanicSteps order={order} onChanged={load} /> : null}

      {/* ---------- Отчёт ---------- */}
      {hasReport ? (
        <Button
          icon="document-text"
          title="Открыть отчёт о проверке"
          variant={isCustomer && order.status === 'report_ready' ? 'primary' : 'secondary'}
          onPress={() => router.push({ pathname: '/report/[orderId]', params: { orderId: order.id } })}
        />
      ) : null}

      {isCustomer && order.status === 'report_ready' ? (
        <Button
          icon="checkmark-done"
          variant="success"
          title="Подтвердить и завершить заказ"
          onPress={async () => {
            const ok = await confirmAction('Завершить заказ?', 'Подтвердите, что механик провёл проверку и передал отчёт.', 'Завершить');
            if (!ok) return;
            try {
              await api.advanceOrder(order.id, 'completed');
              load();
            } catch (e) {
              notify('Ошибка', (e as Error).message);
            }
          }}
        />
      ) : null}

      {/* ---------- Отзыв ---------- */}
      {isCustomer && order.status === 'completed' ? <ReviewBlock order={order} review={review} onChanged={load} /> : null}

      {/* ---------- Админ ---------- */}
      {role === 'admin' ? (
        <AdminBlock order={order} offers={offers} mechanics={mechanics} names={adminNames} />
      ) : null}

      {/* ---------- Безопасность и отмена ---------- */}
      {(isCustomer || isMechanic) && order.status !== 'cancelled' ? (
        <SafetyBlock order={order} isCustomer={isCustomer} isMechanic={isMechanic} onChanged={load} />
      ) : null}
    </Screen>
  );
}

// ---------------- Прогресс заказа ----------------

const TIMELINE_LABELS: Record<string, string> = {
  assigned: 'Механик выбран',
  on_the_way: 'В пути',
  arrived: 'На месте',
  inspecting: 'Проверка',
  report_ready: 'Отчёт',
  completed: 'Готово',
};

function Timeline({ status }: { status: OrderStatus }) {
  const current = TIMELINE.indexOf(status);
  return (
    <Card>
      <View style={styles.timeline}>
        {TIMELINE.map((s, i) => {
          const done = i <= current;
          return (
            <View key={s} style={styles.timelineStep}>
              <View style={[styles.timelineDot, done && styles.timelineDotDone]}>
                {done ? <Icon name="checkmark" size={12} color={colors.onPrimary} /> : null}
              </View>
              <Text style={[styles.timelineLabel, done && styles.timelineLabelDone]} numberOfLines={1}>
                {TIMELINE_LABELS[s]}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

// ---------------- Отклики для заказчика ----------------

function CustomerOffers({
  order,
  offers,
  mechanics,
  onChanged,
}: {
  order: Order;
  offers: Offer[];
  mechanics: Record<string, MechanicCard>;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const pending = offers.filter((o) => o.status === 'pending');

  async function act(offer: Offer, action: 'accept' | 'reject') {
    const name = mechanics[offer.mechanic_id]?.full_name ?? 'механика';
    const ok =
      action === 'accept'
        ? await confirmAction('Выбрать механика?', `${name} приедет за ${formatPrice(offer.price)}. Остальные отклики будут отклонены.`, 'Выбрать')
        : await confirmAction('Отклонить отклик?', `Отклик ${name} будет отклонён.`, 'Отклонить');
    if (!ok) return;
    setBusy(offer.id);
    try {
      if (action === 'accept') await api.acceptOffer(offer.id);
      else await api.rejectOffer(offer.id);
      onChanged();
    } catch (e) {
      notify('Ошибка', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section title={`Отклики механиков · ${pending.length}`}>
      {pending.length === 0 ? (
        <Card>
          <View style={styles.inline}>
            <Icon name="time-outline" size={20} color={colors.muted} />
            <Text style={[type.small, styles.flex]}>
              Ждём откликов. Механики вашего города получат заявку и предложат цену — согласятся с вашей или назовут свою.
            </Text>
          </View>
        </Card>
      ) : null}
      {pending.map((offer) => {
        const m = mechanics[offer.mechanic_id];
        const diff = offer.price - order.price;
        return (
          <Card key={offer.id}>
            <View style={styles.personRow}>
              <Avatar name={m?.full_name ?? '?'} />
              <View style={styles.flex}>
                <View style={styles.inline}>
                  <Text style={type.heading}>{m?.full_name ?? 'Механик'}</Text>
                  {m?.verified ? <Icon name="shield-checkmark" size={16} color={colors.success} /> : null}
                </View>
                <View style={styles.inline}>
                  <Stars value={Number(m?.rating_avg ?? 0)} />
                  <Text style={type.small}>
                    {m?.reviews_count ?? 0} отзывов · {m?.completed_count ?? 0} проверок
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.offerPrice}>{formatPrice(offer.price)}</Text>
              {diff === 0 ? (
                <Badge label="Ваша цена" tone="success" icon="checkmark" />
              ) : (
                <Badge label={`${diff > 0 ? '+' : '−'}${formatPrice(Math.abs(diff))} к вашей цене`} tone={diff > 0 ? 'warning' : 'success'} />
              )}
            </View>
            {offer.message ? <Text style={type.body}>«{offer.message}»</Text> : null}
            <View style={styles.actions}>
              <View style={styles.flex}>
                <Button title="Выбрать" icon="checkmark-circle" loading={busy === offer.id} onPress={() => act(offer, 'accept')} />
              </View>
              <View style={styles.flex}>
                <Button title="Отклонить" variant="danger" disabled={busy === offer.id} onPress={() => act(offer, 'reject')} />
              </View>
            </View>
            {m ? (
              <Button
                variant="ghost"
                compact
                title="Профиль и отзывы"
                onPress={() => router.push({ pathname: '/mechanic/[id]', params: { id: m.id } })}
              />
            ) : null}
          </Card>
        );
      })}
    </Section>
  );
}

// ---------------- Отклик механика ----------------

function MechanicOfferForm({ order, myOffer, onChanged }: { order: Order; myOffer?: Offer; onChanged: () => void }) {
  const [priceText, setPriceText] = useState(String(myOffer?.price ?? order.price));
  const [message, setMessage] = useState(myOffer?.message ?? '');
  const [editing, setEditing] = useState(!myOffer || myOffer.status !== 'pending');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(price: number) {
    setError('');
    if (!price || price < 5000 || price > 200000) return setError('Цена — от 5 000 до 200 000 ₸.');
    setBusy(true);
    try {
      await api.makeOffer(order.id, price, message.trim() || null);
      setEditing(false);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (myOffer?.status === 'pending' && !editing) {
    return (
      <Section title="Ваш отклик">
        <Card>
          <View style={styles.priceRow}>
            <Text style={styles.offerPrice}>{formatPrice(myOffer.price)}</Text>
            <Badge label="Ждёт решения покупателя" tone="primary" icon="time" />
          </View>
          {myOffer.message ? <Text style={type.body}>«{myOffer.message}»</Text> : null}
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button variant="secondary" title="Изменить цену" onPress={() => setEditing(true)} />
            </View>
            <View style={styles.flex}>
              <Button
                variant="danger"
                title="Отозвать"
                loading={busy}
                onPress={async () => {
                  const ok = await confirmAction('Отозвать отклик?', 'Покупатель больше не увидит ваше предложение.', 'Отозвать');
                  if (!ok) return;
                  setBusy(true);
                  try {
                    await api.withdrawOffer(myOffer.id);
                    onChanged();
                  } catch (e) {
                    notify('Ошибка', (e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </View>
          </View>
        </Card>
      </Section>
    );
  }

  const price = Number(priceText.replace(/\D/g, ''));
  return (
    <Section title="Откликнуться">
      <Card>
        {myOffer?.status === 'rejected' ? <Notice tone="warning">Покупатель отклонил ваш прошлый отклик. Можно предложить снова.</Notice> : null}
        <Button
          icon="checkmark-circle"
          title={`Взять за ${formatPrice(order.price)}`}
          loading={busy && price === order.price}
          onPress={() => send(order.price)}
        />
        <Divider />
        <Text style={type.label}>Или предложите свою цену</Text>
        <View style={styles.chipsRow}>
          {[order.price + 3000, order.price + 5000, order.price + 10000].map((p) => (
            <Chip key={p} label={formatPrice(p)} selected={price === p} onPress={() => setPriceText(String(p))} />
          ))}
        </View>
        <Field label="Ваша цена, ₸" value={priceText} onChangeText={setPriceText} keyboardType="number-pad" />
        <Field
          label="Сообщение покупателю (необязательно)"
          value={message}
          onChangeText={setMessage}
          maxLength={300}
          placeholder="Например: возьму толщиномер и сканер, проверю ходовую"
        />
        <ErrorText>{error}</ErrorText>
        <Button variant="secondary" icon="pricetag" title="Предложить свою цену" loading={busy && price !== order.price} onPress={() => send(price)} />
      </Card>
    </Section>
  );
}

// ---------------- Шаги механика ----------------

function MechanicSteps({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);

  async function advance(status: OrderStatus) {
    setBusy(true);
    try {
      await api.advanceOrder(order.id, status);
      onChanged();
    } catch (e) {
      notify('Ошибка', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (order.status === 'assigned') {
    return (
      <Section title="Следующий шаг">
        <Notice>Когда выедете к машине, нажмите «Выехал» — покупатель увидит вас на карте.</Notice>
        <Button icon="navigate" title="Выехал" loading={busy} onPress={() => advance('on_the_way')} />
      </Section>
    );
  }
  if (order.status === 'on_the_way') {
    return (
      <Section title="Следующий шаг">
        <Button icon="flag" title="Я на месте" loading={busy} onPress={() => advance('arrived')} />
      </Section>
    );
  }
  if (order.status === 'arrived') {
    return (
      <Section title="Следующий шаг">
        <Button icon="construct" title="Начать проверку" loading={busy} onPress={() => advance('inspecting')} />
      </Section>
    );
  }
  if (order.status === 'inspecting') {
    return (
      <Section title="Следующий шаг">
        <Button
          icon="clipboard"
          title="Заполнить отчёт"
          onPress={() => router.push({ pathname: '/report/[orderId]', params: { orderId: order.id } })}
        />
      </Section>
    );
  }
  return null;
}

// ---------------- Отзыв ----------------

function ReviewBlock({ order, review, onChanged }: { order: Order; review: Review | null; onChanged: () => void }) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (review) {
    return (
      <Section title="Ваш отзыв">
        <Card>
          <Stars value={review.rating} size={20} />
          {review.text ? <Text style={type.body}>{review.text}</Text> : null}
        </Card>
      </Section>
    );
  }

  return (
    <Section title="Оцените механика">
      <Card>
        <Stars value={rating} size={32} onChange={setRating} />
        <Field label="Отзыв (необязательно)" value={text} onChangeText={setText} multiline maxLength={1000} placeholder="Что понравилось, что нет" style={styles.multiline} />
        <ErrorText>{error}</ErrorText>
        <Button
          title="Отправить отзыв"
          icon="send"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            setError('');
            try {
              await api.leaveReview(order.id, rating, text);
              onChanged();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </Card>
    </Section>
  );
}

// ---------------- Безопасность и отмена ----------------

function SafetyBlock({
  order,
  isCustomer,
  isMechanic,
  onChanged,
}: {
  order: Order;
  isCustomer: boolean;
  isMechanic: boolean;
  onChanged: () => void;
}) {
  const { profile } = useAuth();
  const [mode, setMode] = useState<'none' | 'cancel' | 'complaint'>('none');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canCancel = isCustomer
    ? ['new', 'has_offers', 'assigned', 'on_the_way'].includes(order.status)
    : isMechanic && ['assigned', 'on_the_way', 'arrived'].includes(order.status);
  const isActive = ACTIVE_STATUSES.includes(order.status);
  const reasons = isCustomer ? CUSTOMER_CANCEL_REASONS : MECHANIC_CANCEL_REASONS;

  async function sos() {
    const ok = await confirmAction(
      'SOS',
      'Мы сообщим администратору и передадим вашу геопозицию. Затем откроется звонок на 112.',
      'Отправить SOS',
    );
    if (!ok || !profile) return;
    let coords: { lat: number; lng: number } | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }
    } catch {
      // Геопозиция не обязательна для SOS.
    }
    await supabase.from('complaints').insert({
      order_id: order.id,
      author_id: profile.id,
      kind: 'sos',
      body: 'SOS из заказа',
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    });
    Linking.openURL('tel:112');
  }

  async function submit() {
    setError('');
    if (reason.trim().length < 3) return setError('Опишите причину.');
    setBusy(true);
    try {
      if (mode === 'cancel') {
        await api.cancelOrder(order.id, reason.trim());
        onChanged();
      } else if (mode === 'complaint' && profile) {
        const { error: insertError } = await supabase
          .from('complaints')
          .insert({ order_id: order.id, author_id: profile.id, kind: 'complaint', body: reason.trim() });
        if (insertError) throw new Error('Не удалось отправить жалобу.');
        notify('Жалоба отправлена', 'Администратор рассмотрит её и свяжется с вами.');
      }
      setMode('none');
      setReason('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Безопасность">
      {isActive ? <Button icon="alert-circle" variant="danger" title="SOS — экстренная помощь" onPress={sos} /> : null}
      {mode === 'none' ? (
        <View style={styles.actions}>
          {isActive || order.status === 'completed' ? (
            <View style={styles.flex}>
              <Button compact variant="ghost" icon="flag-outline" title="Пожаловаться" onPress={() => setMode('complaint')} />
            </View>
          ) : null}
          {canCancel ? (
            <View style={styles.flex}>
              <Button compact variant="ghost" icon="close-circle-outline" title={isCustomer ? 'Отменить заявку' : 'Отказаться'} onPress={() => setMode('cancel')} />
            </View>
          ) : null}
        </View>
      ) : (
        <Card>
          <Text style={type.heading}>{mode === 'cancel' ? 'Причина отмены' : 'Опишите проблему'}</Text>
          {mode === 'cancel' ? (
            <View style={styles.chipsRow}>
              {reasons.map((r) => (
                <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
              ))}
            </View>
          ) : null}
          <Field label="Текст" value={reason} onChangeText={setReason} multiline maxLength={500} style={styles.multiline} />
          <ErrorText>{error}</ErrorText>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button variant="secondary" title="Назад" onPress={() => setMode('none')} />
            </View>
            <View style={styles.flex}>
              <Button variant={mode === 'cancel' ? 'danger' : 'primary'} title={mode === 'cancel' ? 'Отменить' : 'Отправить'} loading={busy} onPress={submit} />
            </View>
          </View>
        </Card>
      )}
    </Section>
  );
}

// ---------------- Админ ----------------

function AdminBlock({
  order,
  offers,
  mechanics,
  names,
}: {
  order: Order;
  offers: Offer[];
  mechanics: Record<string, MechanicCard>;
  names: Record<string, { full_name: string; phone: string }>;
}) {
  const customer = names[order.customer_id];
  const mechanic = order.mechanic_id ? names[order.mechanic_id] : undefined;
  return (
    <Section title="Для администратора">
      <Card>
        <Row icon="person-outline" label="Покупатель" value={customer ? `${customer.full_name}, ${customer.phone}` : '—'} />
        <Row icon="construct-outline" label="Механик" value={mechanic ? `${mechanic.full_name}, ${mechanic.phone}` : '—'} />
        <Divider />
        <Text style={type.label}>Отклики ({offers.length})</Text>
        {offers.map((o) => (
          <Row key={o.id} label={mechanics[o.mechanic_id]?.full_name ?? 'Механик'} value={`${formatPrice(o.price)} · ${o.status}`} />
        ))}
      </Card>
      {order.mechanic_id ? (
        <Button
          variant="secondary"
          icon="eye"
          title="Открыть переписку"
          onPress={() => router.push({ pathname: '/chat/[orderId]', params: { orderId: order.id } })}
        />
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badges: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  offerPrice: { fontSize: 22, fontWeight: '800', color: colors.ink },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  timeline: { flexDirection: 'row', justifyContent: 'space-between' },
  timelineStep: { alignItems: 'center', gap: 6, flex: 1 },
  timelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  timelineLabel: { fontSize: 10, color: colors.muted, textAlign: 'center' },
  timelineLabelDone: { color: colors.ink, fontWeight: '600' },
});
