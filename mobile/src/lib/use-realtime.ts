import { useEffect, useRef } from 'react';

import { supabase } from './supabase';

type Subscription = {
  table: string;
  filter?: string;
  event?: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
};

type ChangePayload = { table: string; eventType: string; new: Record<string, unknown> };

// Подписка на изменения в базе (Supabase Realtime). Права проверяются политиками RLS.
export function useRealtime(
  name: string,
  subscriptions: Subscription[],
  onChange: (payload: ChangePayload) => void,
  enabled = true,
) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  }, [onChange]);

  const key = subscriptions.map((s) => `${s.table}:${s.event ?? '*'}:${s.filter ?? ''}`).join('|');

  useEffect(() => {
    if (!enabled) return;
    const channel = supabase.channel(`${name}-${Math.random().toString(36).slice(2)}`);
    for (const s of subscriptions) {
      channel.on(
        'postgres_changes' as never,
        { event: s.event ?? '*', schema: 'public', table: s.table, filter: s.filter } as never,
        (payload: ChangePayload) => callback.current(payload),
      );
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // Подписки пересоздаются только при смене набора таблиц/фильтров.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, key, enabled]);
}
