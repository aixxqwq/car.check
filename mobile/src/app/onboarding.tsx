import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, ErrorText, Field, Icon, Screen, Section, type IconName } from '@/components/ui';
import { colors, radius, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { HOME } from '@/lib/routes';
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
  if (profile) return <Redirect href={HOME} />;

  async function save() {
    setError('');
    const normalizedPhone = normalizePhone(phone);
    if (!role) return setError('Выберите, кто вы.');
    if (fullName.trim().length < 2) return setError('Введите имя.');
    if (!city) return setError('Выберите город.');
    if (!normalizedPhone) return setError('Введите номер в формате +7 7XX XXX XX XX.');
    if (!consent) return setError('Без согласия на обработку данных регистрация невозможна.');

    setLoading(true);
    const userId = session!.user.id;
    const { error: insertError } = await supabase.from('profiles').insert({
      id: userId,
      role,
      full_name: fullName.trim(),
      city,
      phone: normalizedPhone,
      personal_data_consent_at: new Date().toISOString(),
    });
    if (!insertError && role === 'mechanic') {
      await supabase.from('mechanic_profiles').insert({ id: userId });
    }
    if (insertError) {
      setLoading(false);
      setError('Не удалось сохранить профиль. Попробуйте ещё раз.');
      return;
    }
    await refreshProfile();
    setLoading(false);
    router.replace(HOME);
  }

  return (
    <Screen>
      <Section title="Кто вы?">
        <View style={styles.roles}>
          <RoleCard
            icon="car"
            title="Покупаю авто"
            text="Вызвать механика для проверки"
            selected={role === 'customer'}
            onPress={() => setRole('customer')}
          />
          <RoleCard
            icon="construct"
            title="Я механик"
            text="Получать заказы на проверку"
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
        hint="Виден второй стороне только после того, как механик выбран для заказа."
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
          {consent ? <Icon name="checkmark" size={16} color={colors.onPrimary} /> : null}
        </View>
        <Text style={[type.small, styles.flex]}>
          Я согласен(на) на сбор и обработку моих персональных данных (имя, телефон, город; для механиков —
          геолокация во время заказа; переписка в чате заказа, которую администрация может просматривать для
          безопасности) в соответствии с Законом РК «О персональных данных и их защите».
        </Text>
      </Pressable>

      <ErrorText>{error}</ErrorText>
      <Button title="Продолжить" onPress={save} loading={loading} icon="arrow-forward" />
    </Screen>
  );
}

function RoleCard({
  icon,
  title,
  text,
  selected,
  onPress,
}: {
  icon: IconName;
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
      <View style={[styles.roleIcon, selected && styles.roleIconSelected]}>
        <Icon name={icon} size={22} color={selected ? colors.onPrimary : colors.primary} />
      </View>
      <Text style={type.heading}>{title}</Text>
      <Text style={type.small}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  roles: { flexDirection: 'row', gap: space.md },
  roleCard: {
    flex: 1,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: space.sm,
  },
  roleCardSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  roleIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconSelected: { backgroundColor: colors.primary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  consent: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
});
