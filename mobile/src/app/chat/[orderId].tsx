import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, Loading, Notice } from '@/components/ui';
import { colors, radius, space, type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { Message, Order } from '@/lib/types';
import { useRealtime } from '@/lib/use-realtime';

const PHONE_PATTERN = /(\+?7|8)[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}/;

export default function ChatScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { profile } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<FlatList<Message>>(null);

  const load = useCallback(async () => {
    if (!orderId) return;
    const [o, m] = await Promise.all([
      supabase.from('orders').select('*').eq('id', orderId).maybeSingle(),
      supabase.from('messages').select('*').eq('order_id', orderId).order('created_at', { ascending: true }),
    ]);
    setOrder((o.data as Order | null) ?? null);
    setMessages((m.data as Message[]) ?? []);
    setLoaded(true);
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useRealtime(
    `chat-${orderId}`,
    [{ table: 'messages', filter: `order_id=eq.${orderId}`, event: 'INSERT' }],
    (payload) => {
      const incoming = payload.new as unknown as Message;
      setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
    },
    !!orderId,
  );

  if (!loaded) return <Loading />;
  if (!order || !profile) {
    return (
      <View style={styles.center}>
        <Text style={type.small}>Чат недоступен.</Text>
      </View>
    );
  }

  const isParty = order.customer_id === profile.id || order.mechanic_id === profile.id;
  const canWrite = isParty && order.status !== 'cancelled';
  const looksLikePhone = PHONE_PATTERN.test(text);

  function senderLabel(senderId: string) {
    if (senderId === profile?.id) return 'Вы';
    if (senderId === order?.customer_id) return 'Покупатель';
    if (senderId === order?.mechanic_id) return 'Механик';
    return 'Участник';
  }

  async function send() {
    const body = text.trim();
    if (!body || !profile || !order) return;
    setSending(true);
    setError('');
    const { data, error: insertError } = await supabase
      .from('messages')
      .insert({ order_id: order.id, sender_id: profile.id, body })
      .select()
      .single();
    setSending(false);
    if (insertError) {
      setError('Сообщение не отправлено. Попробуйте ещё раз.');
      return;
    }
    setText('');
    const sent = data as Message;
    setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: order.car_title }} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={
            <Notice>
              {profile.role === 'admin'
                ? 'Вы просматриваете переписку как администратор.'
                : 'Переписка сохраняется и может быть проверена администрацией для безопасности. Не передавайте номера карт и пароли.'}
            </Notice>
          }
          ListEmptyComponent={<Text style={[type.small, styles.emptyText]}>Напишите первое сообщение.</Text>}
          renderItem={({ item }) => {
            const mine = item.sender_id === profile.id;
            return (
              <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                  {!mine ? <Text style={styles.sender}>{senderLabel(item.sender_id)}</Text> : null}
                  <Text style={[styles.body, mine && styles.bodyMine]}>{item.body}</Text>
                  <View style={styles.metaRow}>
                    {item.flagged && profile.role === 'admin' ? (
                      <Icon name="warning" size={12} color={mine ? colors.onPrimary : colors.danger} />
                    ) : null}
                    <Text style={[styles.time, mine && styles.timeMine]}>
                      {new Date(item.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
        {canWrite ? (
          <View style={styles.composer}>
            {looksLikePhone ? (
              <Text style={styles.warning}>
                Номер телефона не нужно отправлять в чат — он уже доступен в карточке заказа.
              </Text>
            ) : null}
            {error ? <Text style={styles.warning}>{error}</Text> : null}
            <View style={styles.inputRow}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Сообщение"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={1000}
                style={styles.input}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Отправить"
                onPress={send}
                disabled={sending || !text.trim()}
                style={[styles.send, (sending || !text.trim()) && styles.sendDisabled]}>
                <Icon name="send" size={18} color={colors.onPrimary} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: space.lg, gap: space.sm },
  emptyText: { textAlign: 'center', marginTop: space.xl },
  bubbleRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '80%', borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 9, gap: 2 },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  bubbleOther: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
  sender: { fontSize: 12, fontWeight: '700', color: colors.primary },
  body: { fontSize: 15, color: colors.ink, lineHeight: 20 },
  bodyMine: { color: colors.onPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  time: { fontSize: 11, color: colors.muted },
  timeMine: { color: 'rgba(255,255,255,0.75)' },
  composer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: space.sm,
    gap: 6,
  },
  warning: { fontSize: 12, color: colors.warning, paddingHorizontal: space.sm },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 15,
    color: colors.ink,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
});
