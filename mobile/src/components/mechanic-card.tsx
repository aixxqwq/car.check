import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar, Badge, Card, Icon, Stars, formatPrice } from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import type { MechanicCard as Mechanic } from '@/lib/types';

export function MechanicCard({ mechanic }: { mechanic: Mechanic }) {
  return (
    <Card onPress={() => router.push({ pathname: '/mechanic/[id]', params: { id: mechanic.id } })}>
      <View style={styles.row}>
        <Avatar name={mechanic.full_name} size={52} />
        <View style={styles.flex}>
          <View style={styles.inline}>
            <Text style={type.heading} numberOfLines={1}>
              {mechanic.full_name}
            </Text>
            {mechanic.verified ? <Icon name="shield-checkmark" size={16} color={colors.success} /> : null}
          </View>
          <View style={styles.inline}>
            <Stars value={Number(mechanic.rating_avg)} />
            <Text style={type.small}>
              {Number(mechanic.rating_avg) > 0 ? Number(mechanic.rating_avg).toFixed(1) : 'нет оценок'} ·{' '}
              {mechanic.reviews_count} отзывов
            </Text>
          </View>
        </View>
        <Icon name="chevron-forward" size={20} color={colors.muted} />
      </View>
      <View style={styles.badges}>
        {mechanic.experience_years ? <Badge label={`Опыт ${mechanic.experience_years} лет`} tone="neutral" icon="time" /> : null}
        <Badge label={`${mechanic.completed_count} проверок`} tone="primary" icon="checkmark-done" />
        {mechanic.price_from ? <Badge label={`от ${formatPrice(mechanic.price_from)}`} tone="accent" /> : null}
      </View>
      {mechanic.brands.length ? (
        <Text style={type.small} numberOfLines={1}>
          {mechanic.brands.join(' · ')}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: 4 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
