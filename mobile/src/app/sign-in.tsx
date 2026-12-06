import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorText, Field, Icon, Notice } from '@/components/ui';
import { colors, radius, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { HOME } from '@/lib/routes';
import { supabase } from '@/lib/supabase';

type Mode = 'sign-in' | 'sign-up';

export default function SignInScreen() {
  const { session } = useAuth();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (session) return <Redirect href={HOME} />;

  async function submit() {
    setError('');
    setInfo('');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setError('Введите корректный email.');
    if (password.length < 8) return setError('Пароль — минимум 8 символов.');

    setLoading(true);
    if (mode === 'sign-in') {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      setLoading(false);
      if (signInError) return setError('Неверный email или пароль.');
      router.replace(HOME);
      return;
    }

    const { data, error: signUpError } = await supabase.auth.signUp({ email: cleanEmail, password });
    setLoading(false);
    if (signUpError) {
      setError(
        signUpError.message.includes('already registered')
          ? 'Этот email уже зарегистрирован. Войдите.'
          : 'Не удалось создать аккаунт. Попробуйте ещё раз.',
      );
      return;
    }
    if (!data.session) {
      setInfo('Мы отправили письмо для подтверждения. Подтвердите почту и войдите.');
      setMode('sign-in');
      return;
    }
    router.replace(HOME);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={styles.logo}>
              <Icon name="car-sport" size={34} color={colors.accent} />
            </View>
            <Text style={styles.brand}>Car Check</Text>
            <Text style={styles.tagline}>
              Механик приедет к машине и проверит её до покупки. Без сюрпризов после сделки.
            </Text>
            <View style={styles.features}>
              <Feature icon="shield-checkmark" text="Проверенные механики" />
              <Feature icon="pricetag" text="Цену предлагаете вы" />
              <Feature icon="navigate" text="Видно, как едет механик" />
            </View>
          </View>

          <View style={styles.form}>
            <Text style={type.title}>{mode === 'sign-in' ? 'Вход' : 'Регистрация'}</Text>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <Field
              label="Пароль"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
              placeholder="Минимум 8 символов"
            />
            <ErrorText>{error}</ErrorText>
            {info ? <Notice tone="success">{info}</Notice> : null}
            <Button title={mode === 'sign-in' ? 'Войти' : 'Создать аккаунт'} onPress={submit} loading={loading} />
            <Button
              variant="ghost"
              title={mode === 'sign-in' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
              onPress={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                setError('');
              }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Feature({ icon, text }: { icon: 'shield-checkmark' | 'pricetag' | 'navigate'; text: string }) {
  return (
    <View style={styles.feature}>
      <Icon name={icon} size={16} color={colors.accent} />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.navy },
  flex: { flex: 1 },
  container: { flexGrow: 1 },
  hero: { padding: space.xl, paddingTop: space.xxl, gap: space.md },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.8 },
  tagline: { fontSize: 16, color: 'rgba(255,255,255,0.75)', lineHeight: 22 },
  features: { gap: space.sm, marginTop: space.sm },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  featureText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  form: {
    flexGrow: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg + 8,
    borderTopRightRadius: radius.lg + 8,
    padding: space.xl,
    gap: space.lg,
  },
});
