import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, ErrorText, Field, Section, palette } from '@/components/form';
import { useAuth } from '@/lib/auth';
import { CITIES } from '@/lib/cities';
import { supabase } from '@/lib/supabase';
import type { Role } from '@/lib/types';

// Приводит ввод вида "8 701 123 45 67" или "+7 (701) 123-45-67" к "+77011234567".
function normalizePhone(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 11 && (digits.startsWith('8') || digits.startsWith('7'))) {
    digits = digits.slice(1);
  }
  return digits.length === 10 ? `+7${digits}` : null;
}

export default function OnboardingScreen() {
  const { session, profile, refreshProfile } = useAuth();
  const [role, setRole] = useState<Exclude<Role, 'admin'> | null>(null);
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!session) return <Redirect href="/sign-in" />;
  if (profile) return <Redirect href="/" />;

  async function save() {
    setError('');
    const normalizedPhone = normalizePhone(phone);
    if (!role) return setError('Выберите, кто вы.');
    if (fullName.trim().length < 2) return setError('Введите имя.');
    if (!city) return setError('Выберите город.');
    if (!normalizedPhone) return setError('Введите номер в формате +7 7XX XXX XX XX.');
    if (!consent) return setError('Без согласия на обработку данных регистрация невозможна.');

    setLoading(true);
    const { error: insertError } = await supabase.from('profiles').insert({
      id: session!.user.id,
      role,
      full_name: fullName.trim(),
      city,
      phone: normalizedPhone,
      personal_data_consent_at: new Date().toISOString(),
    });
    if (insertError) {
      setLoading(false);
      setError('Не удалось сохранить профиль. Попробуйте ещё раз.');
      return;
    }
    await refreshProfile();
    setLoading(false);
    router.replace('/');
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Section title="Кто вы?">
        <View style={styles.roles}>
          <RoleCard
            title="Покупаю авто"
            text="Хочу вызвать механика для проверки машины"
            selected={role === 'customer'}
            onPress={() => setRole('customer')}
          />
          <RoleCard
            title="Я механик"
            text="Хочу получать заказы на проверку авто"
            selected={role === 'mechanic'}
            onPress={() => setRole('mechanic')}
          />
        </View>
      </Section>

      <Field label="Имя" value={fullName} onChangeText={setFullName} placeholder="Например, Айша" />
      <Field
        label="Телефон"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="+7 7XX XXX XX XX"
      />

      <Section title="Город">
        <View style={styles.chips}>
          {CITIES.map((c) => (
            <Chip key={c.name} label={c.name} selected={city === c.name} onPress={() => setCity(c.name)} />
          ))}
        </View>
      </Section>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: consent }}
        onPress={() => setConsent(!consent)}
        style={styles.consent}>
        <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
          {consent ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
        <Text style={styles.consentText}>
          Я согласен(на) на сбор и обработку моих персональных данных (имя, телефон, город, а для
          механиков — геолокация во время выполнения заказа) в соответствии с Законом РК «О
          персональных данных и их защите».
        </Text>
      </Pressable>

      <ErrorText>{error}</ErrorText>
      <Button title="Сохранить" onPress={save} loading={loading} />
    </ScrollView>
  );
}

function RoleCard({
  title,
  text,
  selected,
  onPress,
}: {
  title: string;
  text: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.roleCard, selected && styles.roleCardSelected]}>
      <Text style={styles.roleTitle}>{title}</Text>
      <Text style={styles.roleText}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 20, paddingBottom: 48 },
  roles: { flexDirection: 'row', gap: 12 },
  roleCard: {
    flex: 1,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: palette.border,
    gap: 6,
  },
  roleCardSelected: { borderColor: palette.primary, backgroundColor: '#EEF3FF' },
  roleTitle: { fontSize: 16, fontWeight: '700', color: palette.text },
  roleText: { fontSize: 13, color: palette.muted, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  consent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: { backgroundColor: palette.primary, borderColor: palette.primary },
  checkmark: { color: palette.primaryText, fontWeight: '700' },
  consentText: { flex: 1, fontSize: 13, color: palette.muted, lineHeight: 19 },
});
