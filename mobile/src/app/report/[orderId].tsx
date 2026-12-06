import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Chip,
  ErrorText,
  Field,
  Icon,
  Loading,
  Notice,
  Screen,
  Section,
  type BadgeTone,
  type IconName,
} from '@/components/ui';
import { colors, radius, space, type } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { VERDICT_LABELS, type CheckState, type Order, type Report, type ReportChecklist, type Verdict } from '@/lib/types';

const GROUPS: { title: string; icon: IconName; items: string[] }[] = [
  { title: 'Кузов', icon: 'car-sport', items: ['Геометрия кузова', 'Следы ДТП и ремонта', 'Ржавчина', 'Стёкла и оптика'] },
  { title: 'Двигатель и КПП', icon: 'cog', items: ['Запуск и работа двигателя', 'Течи масла и жидкостей', 'Коробка передач', 'Выхлоп и дым'] },
  { title: 'Ходовая', icon: 'git-network', items: ['Подвеска', 'Тормоза', 'Рулевое управление', 'Шины'] },
  { title: 'Электрика и салон', icon: 'flash', items: ['Электроника и кнопки', 'Кондиционер и печка', 'Износ салона'] },
  { title: 'Документы', icon: 'document-text', items: ['VIN совпадает с документами', 'Нет залога и ограничений'] },
];

const PANELS = [
  'Капот',
  'Крыша',
  'Крышка багажника',
  'Переднее левое крыло',
  'Переднее правое крыло',
  'Передняя левая дверь',
  'Передняя правая дверь',
  'Задняя левая дверь',
  'Задняя правая дверь',
  'Заднее левое крыло',
  'Заднее правое крыло',
];

const STATE_META: Record<CheckState, { label: string; icon: IconName; color: string; tone: BadgeTone }> = {
  ok: { label: 'Норма', icon: 'checkmark-circle', color: colors.success, tone: 'success' },
  attention: { label: 'Внимание', icon: 'alert-circle', color: colors.warning, tone: 'warning' },
  problem: { label: 'Проблема', icon: 'close-circle', color: colors.danger, tone: 'danger' },
};

const VERDICT_TONES: Record<Verdict, BadgeTone> = { recommend: 'success', caution: 'warning', not_recommend: 'danger' };

function paintTone(value: number | null | undefined): { label: string; color: string } {
  if (value == null) return { label: '—', color: colors.muted };
  if (value > 1000) return { label: 'шпаклёвка', color: colors.danger };
  if (value > 250) return { label: 'перекрас', color: colors.warning };
  return { label: 'заводская', color: colors.success };
}

export default function ReportScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { profile } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!orderId) return;
    const [o, r] = await Promise.all([
      supabase.from('orders').select('*').eq('id', orderId).maybeSingle(),
      supabase.from('reports').select('*').eq('order_id', orderId).maybeSingle(),
    ]);
    setOrder((o.data as Order | null) ?? null);
    setReport((r.data as Report | null) ?? null);
    setLoaded(true);
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!loaded) return <Loading />;
  if (!order) {
    return (
      <Screen>
        <ErrorText>Заказ не найден.</ErrorText>
      </Screen>
    );
  }
  if (report) return <ReportView report={report} order={order} />;
  if (order.mechanic_id === profile?.id && order.status === 'inspecting') return <ReportForm order={order} onDone={load} />;
  return (
    <Screen>
      <Notice>Отчёт появится, когда механик закончит проверку.</Notice>
    </Screen>
  );
}

// ---------------- Заполнение ----------------

function ReportForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const [items, setItems] = useState<Record<string, CheckState>>(() =>
    Object.fromEntries(GROUPS.flatMap((g) => g.items).map((i) => [i, 'ok' as CheckState])),
  );
  const [paint, setPaint] = useState<Record<string, string>>({});
  const [mileage, setMileage] = useState('');
  const [errors, setErrors] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    if (!verdict) return setError('Выберите итоговую рекомендацию.');
    if (summary.trim().length < 10) return setError('Напишите итог проверки хотя бы парой предложений.');
    const ok = await confirmAction('Отправить отчёт?', 'После отправки отчёт нельзя изменить. Покупатель сразу его увидит.', 'Отправить');
    if (!ok) return;

    const checklist: ReportChecklist = {
      items,
      paint: Object.fromEntries(PANELS.map((p) => [p, paint[p] ? Number(paint[p].replace(/\D/g, '')) || null : null])),
      mileage: mileage ? Number(mileage.replace(/\D/g, '')) || null : null,
      errors: errors.trim(),
    };
    setBusy(true);
    try {
      await api.submitReport(order.id, checklist, verdict, summary.trim());
      onDone();
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Notice>Отметьте состояние каждого пункта. По умолчанию всё «Норма» — меняйте то, где есть замечания.</Notice>

      {GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          <Card>
            {group.items.map((item) => (
              <View key={item} style={styles.checkRow}>
                <Text style={[type.body, styles.flex]}>{item}</Text>
                <View style={styles.stateRow}>
                  {(Object.keys(STATE_META) as CheckState[]).map((state) => {
                    const meta = STATE_META[state];
                    const active = items[item] === state;
                    return (
                      <Pressable
                        key={state}
                        accessibilityRole="button"
                        accessibilityLabel={`${item}: ${meta.label}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => setItems((prev) => ({ ...prev, [item]: state }))}
                        style={[styles.stateButton, active && { backgroundColor: meta.color, borderColor: meta.color }]}>
                        <Icon name={meta.icon} size={18} color={active ? colors.onPrimary : meta.color} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ))}

      <Section title="Толщина краски, мкм">
        <Card>
          <Text style={type.small}>До 250 — заводская краска, 250–1000 — перекрас, больше 1000 — шпаклёвка.</Text>
          {PANELS.map((panel) => {
            const tone = paintTone(paint[panel] ? Number(paint[panel]) : null);
            return (
              <View key={panel} style={styles.paintRow}>
                <Text style={[type.body, styles.flex]}>{panel}</Text>
                <Text style={[styles.paintTone, { color: tone.color }]}>{paint[panel] ? tone.label : ''}</Text>
                <TextInput
                  value={paint[panel] ?? ''}
                  onChangeText={(v) => setPaint((prev) => ({ ...prev, [panel]: v.replace(/\D/g, '') }))}
                  keyboardType="number-pad"
                  placeholder="—"
                  placeholderTextColor={colors.muted}
                  maxLength={4}
                  style={styles.paintInput}
                />
              </View>
            );
          })}
        </Card>
      </Section>

      <Field label="Пробег по одометру, км" value={mileage} onChangeText={setMileage} keyboardType="number-pad" placeholder="Например, 145000" />
      <Field
        label="Ошибки сканера (если есть)"
        value={errors}
        onChangeText={setErrors}
        multiline
        placeholder="Например: P0420 — эффективность катализатора"
        style={styles.multiline}
      />

      <Section title="Итог">
        <View style={styles.verdicts}>
          {(Object.keys(VERDICT_LABELS) as Verdict[]).map((v) => (
            <Chip key={v} label={VERDICT_LABELS[v]} selected={verdict === v} onPress={() => setVerdict(v)} />
          ))}
        </View>
        <Field
          label="Вывод для покупателя"
          value={summary}
          onChangeText={setSummary}
          multiline
          maxLength={2000}
          placeholder="Что в порядке, что требует вложений, на что можно торговаться"
          style={styles.multilineLarge}
        />
      </Section>

      <ErrorText>{error}</ErrorText>
      <Button icon="send" title="Отправить отчёт" loading={busy} onPress={submit} />
    </Screen>
  );
}

// ---------------- Просмотр ----------------

function ReportView({ report, order }: { report: Report; order: Order }) {
  const checklist = report.checklist;
  const counts = { ok: 0, attention: 0, problem: 0 } as Record<CheckState, number>;
  for (const state of Object.values(checklist.items ?? {})) counts[state] += 1;

  return (
    <Screen>
      <Card style={styles.verdictCard}>
        <Text style={type.small}>{order.car_title}</Text>
        <Badge label={VERDICT_LABELS[report.verdict]} tone={VERDICT_TONES[report.verdict]} icon="ribbon" />
        {report.summary ? <Text style={type.body}>{report.summary}</Text> : null}
        <View style={styles.summaryRow}>
          {(Object.keys(STATE_META) as CheckState[]).map((s) => (
            <View key={s} style={styles.summaryItem}>
              <Icon name={STATE_META[s].icon} size={18} color={STATE_META[s].color} />
              <Text style={type.label}>
                {counts[s]} · {STATE_META[s].label}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      {GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          <Card>
            {group.items.map((item) => {
              const state = checklist.items?.[item] ?? 'ok';
              const meta = STATE_META[state];
              return (
                <View key={item} style={styles.checkRow}>
                  <Icon name={meta.icon} size={20} color={meta.color} />
                  <Text style={[type.body, styles.flex]}>{item}</Text>
                  {state !== 'ok' ? <Badge label={meta.label} tone={meta.tone} /> : null}
                </View>
              );
            })}
          </Card>
        </Section>
      ))}

      <Section title="Толщина краски">
        <Card>
          {PANELS.map((panel) => {
            const value = checklist.paint?.[panel] ?? null;
            const tone = paintTone(value);
            return (
              <View key={panel} style={styles.paintRow}>
                <View style={[styles.dot, { backgroundColor: tone.color }]} />
                <Text style={[type.body, styles.flex]}>{panel}</Text>
                <Text style={[type.label, { color: tone.color }]}>{value != null ? `${value} мкм · ${tone.label}` : '—'}</Text>
              </View>
            );
          })}
        </Card>
      </Section>

      <Card>
        <Text style={type.label}>Пробег</Text>
        <Text style={type.body}>{checklist.mileage ? `${checklist.mileage.toLocaleString('ru-RU')} км` : 'не указан'}</Text>
        <Text style={type.label}>Ошибки сканера</Text>
        <Text style={type.body}>{checklist.errors || 'не обнаружены'}</Text>
      </Card>

      <Text style={[type.small, styles.footer]}>
        Отчёт составлен {new Date(report.created_at).toLocaleString('ru-RU')}. Это мнение механика по результатам осмотра, а не
        официальная экспертиза.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 },
  stateRow: { flexDirection: 'row', gap: 6 },
  stateButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paintRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 4 },
  paintTone: { fontSize: 12, fontWeight: '600' },
  paintInput: {
    width: 72,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    textAlign: 'center',
    fontSize: 15,
    color: colors.ink,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  multilineLarge: { minHeight: 120, textAlignVertical: 'top' },
  verdicts: { gap: space.sm },
  verdictCard: { gap: space.md },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footer: { textAlign: 'center' },
});
