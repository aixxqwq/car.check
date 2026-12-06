import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { radius } from '@/constants/theme';

export type MapPoint = {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  description?: string;
  color: string;
};

// Карта с несколькими точками; подстраивает масштаб, когда точки меняются.
export function LiveMap({ points, height = 260 }: { points: MapPoint[]; height?: number }) {
  const mapRef = useRef<MapView>(null);
  const key = points.map((p) => `${p.id}:${p.latitude.toFixed(4)}:${p.longitude.toFixed(4)}`).join('|');

  useEffect(() => {
    if (!mapRef.current || points.length === 0) return;
    mapRef.current.fitToCoordinates(
      points.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
      { edgePadding: { top: 60, right: 60, bottom: 60, left: 60 }, animated: true },
    );
    // Пересчитываем только когда реально сдвинулись точки.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const first = points[0];
  return (
    <MapView
      ref={mapRef}
      style={[styles.map, { height }]}
      initialRegion={
        first
          ? { latitude: first.latitude, longitude: first.longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 }
          : undefined
      }>
      {points.map((p) => (
        <Marker
          key={p.id}
          coordinate={{ latitude: p.latitude, longitude: p.longitude }}
          title={p.title}
          description={p.description}
          pinColor={p.color}
        />
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: { borderRadius: radius.lg, overflow: 'hidden' },
});
