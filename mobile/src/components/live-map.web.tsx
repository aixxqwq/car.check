import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space } from '@/constants/theme';

export type MapPoint = {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  description?: string;
  color: string;
};

// В веб-версии карты нет — показываем точки списком со ссылками на карту.
export function LiveMap({ points }: { points: MapPoint[]; height?: number }) {
  return (
    <View style={styles.box}>
      <Text style={styles.note}>Карта доступна в мобильном приложении. Точки:</Text>
      {points.map((p) => (
        <View key={p.id} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: p.color }]} />
          <Text style={styles.text}>
            {p.title}
            {p.description ? ` — ${p.description}` : ''} ({p.latitude.toFixed(5)}, {p.longitude.toFixed(5)})
          </Text>
        </View>
      ))}
      {points.length === 0 ? <Text style={styles.note}>Пока нет данных.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, gap: space.sm },
  note: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { color: colors.text, fontSize: 13, flex: 1 },
});
