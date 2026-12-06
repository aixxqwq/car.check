import { StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/constants/theme';
import type { City } from '@/lib/cities';

export type LatLng = { latitude: number; longitude: number };

// Карта работает только в мобильном приложении (iOS / Android).
export function MapPicker(_props: { city: City; value: LatLng | null; onChange: (point: LatLng) => void }) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>Карта доступна только в мобильном приложении.</Text>
    </View>
  );
}

export async function addressFromPoint(_point: LatLng): Promise<string> {
  return '';
}

const styles = StyleSheet.create({
  box: { padding: 16, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  text: { color: colors.muted },
});
