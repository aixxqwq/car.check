import * as Location from 'expo-location';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';

import { Button } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import type { City } from '@/lib/cities';

export type LatLng = { latitude: number; longitude: number };

export function MapPicker({
  city,
  value,
  onChange,
}: {
  city: City;
  value: LatLng | null;
  onChange: (point: LatLng) => void;
}) {
  const mapRef = useRef<MapView>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  function select(point: LatLng) {
    setError('');
    onChange(point);
  }

  async function locateMe() {
    setError('');
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Нет доступа к геолокации. Отметьте точку на карте вручную.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      select(point);
      mapRef.current?.animateToRegion({ ...point, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 400);
    } catch {
      setError('Не удалось определить местоположение.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{
          latitude: city.latitude,
          longitude: city.longitude,
          latitudeDelta: 0.15,
          longitudeDelta: 0.15,
        }}
        onPress={(e: MapPressEvent) => select(e.nativeEvent.coordinate)}>
        {value ? <Marker coordinate={value} pinColor={colors.primary} /> : null}
      </MapView>
      <Text style={styles.hint}>Нажмите на карту, где стоит машина.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button variant="secondary" icon="locate" title="Моё местоположение" onPress={locateMe} loading={locating} />
    </View>
  );
}

export async function addressFromPoint(point: LatLng): Promise<string> {
  try {
    const [place] = await Location.reverseGeocodeAsync(point);
    if (!place) return '';
    const street = [place.street, place.streetNumber].filter(Boolean).join(' ');
    return [street || place.name, place.district].filter(Boolean).join(', ');
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  wrapper: { gap: 8 },
  map: { height: 260, borderRadius: radius.lg, overflow: 'hidden' },
  hint: { fontSize: 13, color: colors.muted },
  error: { fontSize: 13, color: colors.danger },
});
