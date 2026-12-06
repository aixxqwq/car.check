import { supabase } from './supabase';

// Понятные сообщения для ошибок из функций базы данных.
const ERROR_MESSAGES: Record<string, string> = {
  only_mechanics: 'Это действие доступно только механикам.',
  order_not_found: 'Заявка не найдена.',
  order_closed: 'Заявка уже закрыта.',
  other_city: 'Заявка из другого города.',
  bad_price: 'Цена должна быть от 5 000 до 200 000 ₸.',
  not_allowed: 'Недостаточно прав для этого действия.',
  offer_unavailable: 'Этот отклик уже недоступен.',
  bad_transition: 'Это действие сейчас недоступно. Обновите экран.',
  reason_required: 'Укажите причину.',
  too_late: 'Отменить уже нельзя — проверка началась.',
};

export function errorText(error: { message?: string } | null | undefined): string {
  if (!error) return '';
  const message = error.message ?? '';
  const key = Object.keys(ERROR_MESSAGES).find((k) => message.includes(k));
  if (key) return ERROR_MESSAGES[key];
  if (message.includes('duplicate key')) return 'Это уже сделано.';
  if (message.toLowerCase().includes('network')) return 'Нет соединения с интернетом.';
  return 'Что-то пошло не так. Попробуйте ещё раз.';
}

export async function callRpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(errorText(error));
  return data;
}

export const api = {
  makeOffer: (orderId: string, price: number, message: string | null) =>
    callRpc('make_offer', { p_order_id: orderId, p_price: price, p_message: message }),
  withdrawOffer: (offerId: string) => callRpc('withdraw_offer', { p_offer_id: offerId }),
  acceptOffer: (offerId: string) => callRpc('accept_offer', { p_offer_id: offerId }),
  rejectOffer: (offerId: string) => callRpc('reject_offer', { p_offer_id: offerId }),
  advanceOrder: (orderId: string, status: string) =>
    callRpc('advance_order', { p_order_id: orderId, p_status: status }),
  cancelOrder: (orderId: string, reason: string) =>
    callRpc('cancel_order', { p_order_id: orderId, p_reason: reason }),
  submitReport: (orderId: string, checklist: unknown, verdict: string, summary: string) =>
    callRpc('submit_report', {
      p_order_id: orderId,
      p_checklist: checklist,
      p_verdict: verdict,
      p_summary: summary,
    }),
  leaveReview: (orderId: string, rating: number, text: string) =>
    callRpc('leave_review', { p_order_id: orderId, p_rating: rating, p_text: text }),
  setMechanicVerified: (mechanicId: string, verified: boolean) =>
    callRpc('set_mechanic_verified', { p_mechanic_id: mechanicId, p_verified: verified }),
  resolveComplaint: (complaintId: string) => callRpc('resolve_complaint', { p_complaint_id: complaintId }),
  async getContact(orderId: string) {
    const data = await callRpc('get_order_contact', { p_order_id: orderId });
    const rows = (data as { full_name: string; phone: string; role: string }[] | null) ?? [];
    return rows[0] ?? null;
  },
};
