import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  ErrorText,
  Field,
  Notice,
  Row,
  Screen,
  Section,
  Stars,
} from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { BRANDS, type MechanicProfile } from '@/lib/types';

const ROLE_LABELS = { customer: 'Покупатель', mechanic: 'Механик', admin: 'Администратор' } as const;

export default function ProfileTab() {
  const { profile, session, signOut } = useAuth();
  if (!profile) return null;

  return (
    <Screen>
      <Card>
        <View style={styles.header}>
          <Avatar name={profile.full_name} size={64} />
          <View style={styles.flex}>
            <Text style={type.title}>{profile.full_name}</Text>
            <Badge label={ROLE_LABELS[profile.role]} tone="primary" />
          </View>
        </View>
        <Row icon="call-outline" label="Телефон" value={profile.phone} />
        <Row icon="business-outline" label="Город" value={profile.city} />
        <Row icon="mail-outline" label="Email" value={session?.user.email ?? '—'} />
      </Card>

      {profile.role === 'mechanic' ? <MechanicEditor /> : null}

      <Section title="О сервисе">
        <Card>
          <Text style={type.small}>
            Ваши данные хранятся только для работы сервиса. Телефон виден второй стороне только после выбора механика. Геопозиция
            механика передаётся только во время активного заказа. Переписка в чатах может просматриваться администрацией для
            безопасности.
          </Text>
        </Card>
      </Section>

      <Button
        variant="danger"
        icon="log-out-outline"
        title="Выйти из аккаунта"
        onPress={async () => {
          const ok = await confirmAction('Выйти?', 'Вы сможете войти снова по email и паролю.', 'Выйти');
          if (!ok) return;
          await signOut();
          router.replace('/sign-in');
        }}
      />
    </Screen>
  );
}

function MechanicEditor() {
  const { profile } = useAuth();
  const [data, setData] = useState<MechanicProfile | null>(null);
  const [bio, setBio] = useState('');
  const [experience, setExperience] = useState('');
  const [priceFrom, setPriceFrom] = useState('');
  const [brands, setBrands] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    let { data: row } = await supabase.from('mechanic_profiles').select('*').eq('id', profile.id).maybeSingle();
    if (!row) {
      // Механики, зарегистрированные до появления профилей, получают пустую анкету.
      await supabase.from('mechanic_profiles').insert({ id: profile.id });
      ({ data: row } = await supabase.from('mechanic_profiles').select('*').eq('id', profile.id).maybeSingle());
    }
    const m = row as MechanicProfile | null;
    setData(m);
    setBio(m?.bio ?? '');
    setExperience(m?.experience_years != null ? String(m.experience_years) : '');
    setPriceFrom(m?.price_from != null ? String(m.price_from) : '');
    setBrands(m?.brands ?? []);
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function save() {
    if (!profile) return;
    setError('');
    setSaved(false);
    const exp = experience ? Number(experience.replace(/\D/g, '')) : null;
    const price = priceFrom ? Number(priceFrom.replace(/\D/g, '')) : null;
    if (exp != null && (exp < 0 || exp > 60)) return setError('Опыт — от 0 до 60 лет.');
    if (price != null && (price < 0 || price > 200000)) return setError('Цена — до 200 000 ₸.');
    setBusy(true);
    const { error: updateError } = await supabase
      .from('mechanic_profiles')
      .update({ bio: bio.trim() || null, experience_years: exp, price_from: price, brands })
      .eq('id', profile.id);
    setBusy(false);
    if (updateError) return setError('Не удалось сохранить анкету.');
    setSaved(true);
    load();
  }

  return (
    <Section title="Анкета механика">
      <Card>
        {data ? (
          <View style={styles.statsRow}>
            {data.verified ? (
              <Badge label="Проверен" tone="success" icon="shield-checkmark" />
            ) : (
              <Badge label="Ждёт проверки администратором" tone="warning" icon="time" />
            )}
            <View style={styles.inline}>
              <Stars value={Number(data.rating_avg)} />
              <Text style={type.small}>
                {data.reviews_count} отзывов · {data.completed_count} проверок
              </Text>
            </View>
          </View>
        ) : null}
        <Field
          label="О себе"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={600}
          placeholder="Чем занимаетесь, какое оборудование берёте на проверку"
          style={styles.multiline}
        />
        <View style={styles.twoCols}>
          <View style={styles.flex}>
            <Field label="Опыт, лет" value={experience} onChangeText={setExperience} keyboardType="number-pad" />
          </View>
          <View style={styles.flex}>
            <Field label="Цена от, ₸" value={priceFrom} onChangeText={setPriceFrom} keyboardType="number-pad" />
          </View>
        </View>
        <Text style={type.label}>Марки, в которых разбираетесь</Text>
        <View style={styles.chips}>
          {BRANDS.map((b) => (
            <Chip
              key={b}
              label={b}
              selected={brands.includes(b)}
              onPress={() => setBrands((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]))}
            />
          ))}
        </View>
        <ErrorText>{error}</ErrorText>
        {saved ? <Notice tone="success">Анкета сохранена — покупатели видят её в каталоге.</Notice> : null}
        <Button title="Сохранить анкету" icon="save" loading={busy} onPress={save} />
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.sm },
  statsRow: { gap: space.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  twoCols: { flexDirection: 'row', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  muted: { color: colors.muted },
});
