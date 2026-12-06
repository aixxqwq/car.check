import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Icon,
  Loading,
  Notice,
  Screen,
  Section,
  Stars,
  formatPrice,
} from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { notify } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import type { MechanicCard, Review } from '@/lib/types';

export default function MechanicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const [mechanic, setMechanic] = useState<MechanicCard | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [m, r] = await Promise.all([
      supabase.from('mechanic_cards').select('*').eq('id', id).maybeSingle(),
      supabase.from('reviews').select('*').eq('mechanic_id', id).order('created_at', { ascending: false }).limit(50),
    ]);
    setMechanic((m.data as MechanicCard | null) ?? null);
    setReviews((r.data as Review[]) ?? []);
    setLoaded(true);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!loaded) return <Loading />;
  if (!mechanic) {
    return (
      <Screen>
        <ErrorText>Механик не найден.</ErrorText>
      </Screen>
    );
  }

  const rating = Number(mechanic.rating_avg);
  const distribution = [5, 4, 3, 2, 1].map((n) => ({ n, count: reviews.filter((r) => r.rating === n).length }));

  return (
    <Screen>
      <Card>
        <View style={styles.header}>
          <Avatar name={mechanic.full_name} size={72} />
          <View style={styles.flex}>
            <Text style={type.title}>{mechanic.full_name}</Text>
            <Text style={type.small}>{mechanic.city}</Text>
            {mechanic.verified ? (
              <Badge label="Проверен администрацией" tone="success" icon="shield-checkmark" />
            ) : (
              <Badge label="Ещё не проверен" tone="neutral" icon="time" />
            )}
          </View>
        </View>
        <View style={styles.stats}>
          <Stat value={rating > 0 ? rating.toFixed(1) : '—'} label="рейтинг" icon="star" />
          <Stat value={String(mechanic.completed_count)} label="проверок" icon="checkmark-done" />
          <Stat value={mechanic.experience_years ? `${mechanic.experience_years}` : '—'} label="лет опыта" icon="time" />
        </View>
        {mechanic.price_from ? <Text style={type.body}>Проверка от {formatPrice(mechanic.price_from)}</Text> : null}
        {mechanic.bio ? <Text style={type.body}>{mechanic.bio}</Text> : null}
        {mechanic.brands.length ? (
          <View style={styles.brands}>
            {mechanic.brands.map((b) => (
              <Badge key={b} label={b} tone="primary" />
            ))}
          </View>
        ) : null}
      </Card>

      {profile?.role === 'customer' ? (
        <>
          <Button
            icon="paper-plane"
            title="Предложить заказ этому механику"
            onPress={() =>
              router.push({ pathname: '/new-order', params: { mechanicId: mechanic.id, mechanicName: mechanic.full_name } })
            }
          />
          <Notice>Телефон механика откроется после того, как вы выберете его для заказа — так безопаснее для обеих сторон.</Notice>
        </>
      ) : null}

      {profile?.role === 'admin' ? (
        <Button
          icon={mechanic.verified ? 'close-circle' : 'shield-checkmark'}
          variant={mechanic.verified ? 'danger' : 'success'}
          title={mechanic.verified ? 'Снять отметку «Проверен»' : 'Отметить как проверенного'}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            try {
              await api.setMechanicVerified(mechanic.id, !mechanic.verified);
              load();
            } catch (e) {
              notify('Ошибка', (e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}

      <Section title={`Отзывы · ${reviews.length}`}>
        {reviews.length ? (
          <Card>
            {distribution.map((d) => (
              <View key={d.n} style={styles.distRow}>
                <Text style={[type.small, styles.distLabel]}>{d.n}</Text>
                <Icon name="star" size={12} color={colors.accent} />
                <View style={styles.distTrack}>
                  <View style={[styles.distFill, { width: `${(d.count / reviews.length) * 100}%` }]} />
                </View>
                <Text style={[type.small, styles.distCount]}>{d.count}</Text>
              </View>
            ))}
          </Card>
        ) : null}
        {reviews.map((r) => (
          <Card key={r.order_id}>
            <View style={styles.reviewTop}>
              <Stars value={r.rating} />
              <Text style={type.small}>{new Date(r.created_at).toLocaleDateString('ru-RU')}</Text>
            </View>
            <Text style={type.body}>{r.text || 'Без комментария'}</Text>
          </Card>
        ))}
        {reviews.length === 0 ? <EmptyState icon="chatbubble-ellipses-outline" title="Пока нет отзывов" /> : null}
      </Section>
    </Screen>
  );
}

function Stat({ value, label, icon }: { value: string; label: string; icon: 'star' | 'checkmark-done' | 'time' }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statValueRow}>
        <Icon name={icon} size={16} color={icon === 'star' ? colors.accent : colors.primary} />
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  stats: { flexDirection: 'row', gap: space.sm, marginVertical: space.sm },
  stat: { flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: 14, padding: space.md, alignItems: 'center', gap: 2 },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.ink },
  brands: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  distLabel: { width: 12, textAlign: 'right' },
  distTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  distFill: { height: 6, backgroundColor: colors.accent },
  distCount: { width: 24, textAlign: 'right' },
});
