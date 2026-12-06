import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { MechanicCard } from '@/components/mechanic-card';
import { Chip, EmptyState, Segmented } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { CITIES } from '@/lib/cities';
import { supabase } from '@/lib/supabase';
import { BRANDS, type MechanicCard as Mechanic } from '@/lib/types';

type Sort = 'rating' | 'price' | 'experience';

export default function MechanicsTab() {
  const { profile } = useAuth();
  const [city, setCity] = useState(profile?.city ?? CITIES[0].name);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [sort, setSort] = useState<Sort>('rating');
  const [brand, setBrand] = useState<string | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data } = await supabase.from('mechanic_cards').select('*').eq('city', city);
    setMechanics((data as Mechanic[]) ?? []);
    setRefreshing(false);
  }, [city]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const list = mechanics
    .filter((m) => (verifiedOnly ? m.verified : true))
    .filter((m) => (brand ? m.brands.includes(brand) : true))
    .sort((a, b) => {
      if (sort === 'price') return (a.price_from ?? Infinity) - (b.price_from ?? Infinity);
      if (sort === 'experience') return (b.experience_years ?? 0) - (a.experience_years ?? 0);
      return Number(b.rating_avg) - Number(a.rating_avg) || b.reviews_count - a.reviews_count;
    });

  return (
    <FlatList
      data={list}
      keyExtractor={(m) => m.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {CITIES.map((c) => (
              <Chip key={c.name} label={c.name} selected={city === c.name} onPress={() => setCity(c.name)} />
            ))}
          </ScrollView>
          <Segmented<Sort>
            value={sort}
            onChange={setSort}
            options={[
              { value: 'rating', label: 'Рейтинг' },
              { value: 'price', label: 'Цена' },
              { value: 'experience', label: 'Опыт' },
            ]}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip
              label="Только проверенные"
              icon="shield-checkmark"
              selected={verifiedOnly}
              onPress={() => setVerifiedOnly(!verifiedOnly)}
            />
            {BRANDS.map((b) => (
              <Chip key={b} label={b} selected={brand === b} onPress={() => setBrand(brand === b ? null : b)} />
            ))}
          </ScrollView>
        </View>
      }
      ListEmptyComponent={
        refreshing ? undefined : (
          <EmptyState
            icon="construct-outline"
            title="Механиков не нашли"
            text="Попробуйте другой город или снимите фильтры. Механики только начинают регистрироваться."
          />
        )
      }
      renderItem={({ item }) => <MechanicCard mechanic={item} />}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.md, paddingBottom: 40 },
  header: { gap: space.md, marginBottom: space.xs },
  chips: { gap: space.sm },
});
