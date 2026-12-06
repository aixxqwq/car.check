import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, ErrorText, Field, palette } from '@/components/form';
import { useAuth } from '@/lib/auth';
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

  if (session) return <Redirect href="/" />;

  async function submit() {
    setError('');
    setInfo('');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError('Введите корректный email.');
      return;
    }
    if (password.length < 8) {
      setError('Пароль — минимум 8 символов.');
      return;
    }

    setLoading(true);
    if (mode === 'sign-in') {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      setLoading(false);
      if (signInError) {
        setError('Неверный email или пароль.');
        return;
      }
      router.replace('/');
    } else {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
      });
      setLoading(false);
      if (signUpError) {
        setError(signUpError.message);
        return;
      }
      if (!data.session) {
        setInfo('Мы отправили письмо для подтверждения. Подтвердите почту и войдите.');
        setMode('sign-in');
        return;
      }
      router.replace('/');
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Car Check</Text>
          <Text style={styles.subtitle}>
            Проверка б/у авто перед покупкой: механик приедет к машине и всё проверит.
          </Text>
        </View>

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
        {info ? <Text style={styles.info}>{info}</Text> : null}

        <Button
          title={mode === 'sign-in' ? 'Войти' : 'Создать аккаунт'}
          onPress={submit}
          loading={loading}
        />
        <Button
          variant="link"
          title={mode === 'sign-in' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
          onPress={() => {
            setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
            setError('');
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 24, gap: 16, flexGrow: 1, justifyContent: 'center' },
  header: { gap: 8, marginBottom: 8 },
  title: { fontSize: 32, fontWeight: '800', color: palette.text },
  subtitle: { fontSize: 16, color: palette.muted, lineHeight: 22 },
  info: { color: palette.success, fontSize: 14 },
});
