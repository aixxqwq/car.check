import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MapPicker, addressFromPoint, type LatLng } from '@/components/map-picker';
import { Button, Chip, ErrorText, Field, Notice, Section } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { HOME } from '@/lib/routes';
import { findCity } from '@/lib/cities';
import { supabase } from '@/lib/supabase';

const PRICE_PRESETS = [15000, 20000, 25000, 30000];
const MIN_PRICE = 5000;
const MAX_PRICE = 200000;
const TIME_SLOTS = Array.from({ length: 12 }, (_, i) => 9 + i); // 09:00–20:00
const DAYS_AHEAD = 14;

function startOfDay(d: Date) {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function dayLabel(day: Date, index: number) {
  if (index === 0) return 'Сегодня';
  if (index === 1) return 'Завтра';
  return day.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function NewOrderScreen() {
  const { session, profile } = useAuth();
  const city = findCity(profile?.city);
  // Заявка из каталога: конкретный механик приглашён и увидит пометку «Вас пригласили».
  const { mechanicId, mechanicName } = useLocalSearchParams<{ mechanicId?: string; mechanicName?: string }>();

  const days = useMemo(() => {
    const today = startOfDay(new Date());
    return Array.from({ length: DAYS_AHEAD }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      return d;
    });
  }, []);

  // Момент открытия экрана — по нему скрываем прошедшие слоты времени.
  const [openedAt] = useState(() => Date.now());
  const [carTitle, setCarTitle] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [point, setPoint] = useState<LatLng | null>(null);
  const [address, setAddress] = useState('');
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [priceText, setPriceText] = useState('20000');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!session || !profile) return <Redirect href={HOME} />;
  if (profile.role !== 'customer') return <Redirect href={HOME} />;

  const price = Number(priceText.replace(/\D/g, ''));

  async function onPointChange(next: LatLng) {
    setPoint(next);
    const found = await addressFromPoint(next);
    if (found) setAddress(found);
  }

  function isSlotInPast(index: number, h: number, now: number = openedAt) {
    const slot = new Date(days[index]);
    slot.setHours(h, 0, 0, 0);
    return slot.getTime() < now + 60 * 60 * 1000; // минимум через час
  }

  async function submit() {
    setError('');
    if (carTitle.trim().length < 2) return setError('Укажите машину: марку, модель и год.');
    if (listingUrl.trim() && !/^https?:\/\//i.test(listingUrl.trim())) {
      return setError('Ссылка должна начинаться с http:// или https://');
    }
    if (!point) return setError('Отметьте на карте, где стоит машина.');
    if (address.trim().length < 3) return setError('Уточните адрес.');
    if (dayIndex === null || hour === null) return setError('Выберите дату и время.');
    if (isSlotInPast(dayIndex, hour, Date.now())) return setError('Выберите время хотя бы через час от текущего.');
    if (!price || price < MIN_PRICE || price > MAX_PRICE) {
      return setError(`Цена — от ${MIN_PRICE.toLocaleString('ru-RU')} до ${MAX_PRICE.toLocaleString('ru-RU')} ₸.`);
    }

    const scheduledAt = new Date(days[dayIndex]);
    scheduledAt.setHours(hour, 0, 0, 0);

    setLoading(true);
    const { error: insertError } = await supabase.from('orders').insert({
      customer_id: profile!.id,
      car_title: carTitle.trim(),
      listing_url: listingUrl.trim() || null,
      city: profile!.city,
      address: address.trim(),
      lat: point.latitude,
      lng: point.longitude,
      scheduled_at: scheduledAt.toISOString(),
      price,
      comment: comment.trim() || null,
      invited_mechanic_id: mechanicId || null,
    });
    setLoading(false);
    if (insertError) {
      setError('Не удалось создать заявку. Проверьте данные и попробуйте снова.');
      return;
    }
    router.dismissTo(HOME);
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {mechanicId ? (
          <Notice>
            Заявку увидит механик {mechanicName ?? ''} с пометкой «Вас пригласили». Другие механики города тоже смогут
            откликнуться.
          </Notice>
        ) : null}
        <Section title="Машина">
          <Field
            label="Марка, модель, год"
            value={carTitle}
            onChangeText={setCarTitle}
            placeholder="Toyota Camry 2018"
          />
          <Field
            label="Ссылка на объявление (необязательно)"
            value={listingUrl}
            onChangeText={setListingUrl}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="https://kolesa.kz/a/show/..."
          />
        </Section>

        <Section title={`Где стоит машина · ${city.name}`}>
          <MapPicker city={city} value={point} onChange={onPointChange} />
          <Field
            label="Адрес"
            value={address}
            onChangeText={setAddress}
            placeholder="Улица, дом, ориентир"
          />
        </Section>

        <Section title="Когда">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {days.map((d, i) => (
              <Chip
                key={d.toISOString()}
                label={dayLabel(d, i)}
                selected={dayIndex === i}
                onPress={() => {
                  setDayIndex(i);
                  if (hour !== null && isSlotInPast(i, hour)) setHour(null);
                }}
              />
            ))}
          </ScrollView>
          {dayIndex !== null ? (
            <View style={styles.wrap}>
              {TIME_SLOTS.filter((h) => !isSlotInPast(dayIndex, h)).map((h) => (
                <Chip
                  key={h}
                  label={`${String(h).padStart(2, '0')}:00`}
                  selected={hour === h}
                  onPress={() => setHour(h)}
                />
              ))}
              {TIME_SLOTS.every((h) => isSlotInPast(dayIndex, h)) ? (
                <Text style={styles.muted}>На этот день свободного времени уже нет.</Text>
              ) : null}
            </View>
          ) : null}
        </Section>

        <Section title="Ваша цена">
          <View style={styles.wrap}>
            {PRICE_PRESETS.map((p) => (
              <Chip
                key={p}
                label={`${p.toLocaleString('ru-RU')} ₸`}
                selected={price === p}
                onPress={() => setPriceText(String(p))}
              />
            ))}
          </View>
          <Field
            label="Или своя сумма, ₸"
            value={priceText}
            onChangeText={setPriceText}
            keyboardType="number-pad"
            hint="Обычно проверка стоит 15 000–25 000 ₸. Механик может предложить свою цену."
          />
        </Section>

        <Field
          label="Комментарий (необязательно)"
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={500}
          placeholder="Что важно проверить, как найти машину"
          style={styles.comment}
        />

        <ErrorText>{error}</ErrorText>
        <Button title="Опубликовать заявку" icon="paper-plane" onPress={submit} loading={loading} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: space.lg, gap: space.xxl, paddingBottom: 48 },
  row: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  muted: { color: colors.muted, fontSize: 14 },
  comment: { minHeight: 90, textAlignVertical: 'top' },
});
