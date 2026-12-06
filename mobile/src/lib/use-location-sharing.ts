import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

// Пока механик в пути или на месте — отправляем его координаты каждые ~10 секунд.
// В Expo Go это работает, пока приложение открыто. Фоновая отправка — в своей сборке приложения.
export function useLocationSharing(orderId: string, mechanicId: string | undefined, active: boolean) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active || !mechanicId) return;
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function start() {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== 'granted') {
        setError('Разрешите доступ к геолокации, чтобы покупатель видел, где вы.');
        setSharing(false);
        return;
      }
      setError('');
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 20 },
        async (pos) => {
          const { error: insertError } = await supabase.from('locations').insert({
            order_id: orderId,
            mechanic_id: mechanicId,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          if (insertError) setError('Не удалось отправить геопозицию.');
        },
      );
      if (cancelled) {
        subscription.remove();
        return;
      }
      setSharing(true);
    }

    start().catch(() => setError('Не удалось включить геолокацию.'));

    return () => {
      cancelled = true;
      subscription?.remove();
      setSharing(false);
    };
  }, [orderId, mechanicId, active]);

  return { sharing: active && sharing, error: active ? error : '' };
}
