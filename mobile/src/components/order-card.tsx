import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge, Card, Icon, formatDateTime, formatPrice } from '@/components/ui';
import { colors, space, type } from '@/constants/theme';
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, type Order } from '@/lib/types';

export function OrderCard({
  order,
  footer,
  highlight,
}: {
  order: Order;
  footer?: ReactNode;
  highlight?: string;
}) {
  const price = order.final_price ?? order.price;
  return (
    <Card onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}>
      <View style={styles.top}>
        <Badge label={ORDER_STATUS_LABELS[order.status]} tone={ORDER_STATUS_TONES[order.status]} />
        {highlight ? <Badge label={highlight} tone="accent" icon="flash" /> : null}
      </View>
      <View style={styles.titleRow}>
        <View style={styles.carIcon}>
          <Icon name="car-sport" size={20} color={colors.primary} />
        </View>
        <Text style={[type.heading, styles.flex]} numberOfLines={1}>
          {order.car_title}
        </Text>
        <Text style={styles.price}>{formatPrice(price)}</Text>
      </View>
      <View style={styles.meta}>
        <Icon name="location-outline" size={15} color={colors.muted} />
        <Text style={[type.small, styles.flex]} numberOfLines={1}>
          {order.address}
        </Text>
      </View>
      <View style={styles.meta}>
        <Icon name="calendar-outline" size={15} color={colors.muted} />
        <Text style={type.small}>{formatDateTime(order.scheduled_at)}</Text>
      </View>
      {footer}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2 },
  carIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  price: { fontSize: 16, fontWeight: '800', color: colors.ink },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
