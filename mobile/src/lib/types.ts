import type { BadgeTone } from '@/components/ui';

export type Role = 'customer' | 'mechanic' | 'admin';

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  city: string;
  phone: string;
  personal_data_consent_at: string;
  created_at: string;
};

export type OrderStatus =
  | 'new'
  | 'has_offers'
  | 'assigned'
  | 'on_the_way'
  | 'arrived'
  | 'inspecting'
  | 'report_ready'
  | 'completed'
  | 'cancelled';

export type Order = {
  id: string;
  customer_id: string;
  mechanic_id: string | null;
  invited_mechanic_id: string | null;
  car_title: string;
  listing_url: string | null;
  city: string;
  address: string;
  lat: number;
  lng: number;
  scheduled_at: string;
  price: number;
  final_price: number | null;
  comment: string | null;
  status: OrderStatus;
  cancel_reason: string | null;
  cancelled_by: string | null;
  created_at: string;
  updated_at: string;
};

export type OfferStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';

export type Offer = {
  id: string;
  order_id: string;
  mechanic_id: string;
  price: number;
  message: string | null;
  status: OfferStatus;
  created_at: string;
  updated_at: string;
};

export type MechanicCard = {
  id: string;
  full_name: string;
  city: string;
  bio: string | null;
  experience_years: number | null;
  brands: string[];
  price_from: number | null;
  verified: boolean;
  rating_avg: number;
  reviews_count: number;
  completed_count: number;
  created_at: string;
};

export type MechanicProfile = {
  id: string;
  bio: string | null;
  experience_years: number | null;
  brands: string[];
  price_from: number | null;
  verified: boolean;
  rating_avg: number;
  reviews_count: number;
  completed_count: number;
};

export type Message = {
  id: string;
  order_id: string;
  sender_id: string;
  body: string;
  flagged: boolean;
  created_at: string;
};

export type LocationPoint = {
  order_id: string;
  mechanic_id: string;
  lat: number;
  lng: number;
  created_at: string;
};

export type Verdict = 'recommend' | 'caution' | 'not_recommend';

export type CheckState = 'ok' | 'attention' | 'problem';

export type ReportChecklist = {
  items: Record<string, CheckState>;
  paint: Record<string, number | null>;
  mileage: number | null;
  errors: string;
};

export type Report = {
  order_id: string;
  mechanic_id: string;
  checklist: ReportChecklist;
  verdict: Verdict;
  summary: string | null;
  created_at: string;
};

export type Review = {
  order_id: string;
  customer_id: string;
  mechanic_id: string;
  rating: number;
  text: string | null;
  created_at: string;
};

export type Complaint = {
  id: string;
  order_id: string | null;
  author_id: string;
  kind: 'complaint' | 'sos';
  body: string | null;
  lat: number | null;
  lng: number | null;
  status: 'open' | 'resolved';
  created_at: string;
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Ждёт откликов',
  has_offers: 'Есть отклики',
  assigned: 'Механик выбран',
  on_the_way: 'Механик в пути',
  arrived: 'Механик на месте',
  inspecting: 'Идёт проверка',
  report_ready: 'Отчёт готов',
  completed: 'Завершён',
  cancelled: 'Отменён',
};

export const ORDER_STATUS_TONES: Record<OrderStatus, BadgeTone> = {
  new: 'neutral',
  has_offers: 'accent',
  assigned: 'primary',
  on_the_way: 'primary',
  arrived: 'primary',
  inspecting: 'warning',
  report_ready: 'success',
  completed: 'success',
  cancelled: 'danger',
};

export const ACTIVE_STATUSES: OrderStatus[] = ['assigned', 'on_the_way', 'arrived', 'inspecting', 'report_ready'];

export const VERDICT_LABELS: Record<Verdict, string> = {
  recommend: 'Рекомендую покупать',
  caution: 'Можно брать, но с торгом',
  not_recommend: 'Не рекомендую',
};

export const BRANDS = [
  'Toyota',
  'Lexus',
  'Hyundai',
  'Kia',
  'Chevrolet',
  'Nissan',
  'Mitsubishi',
  'Volkswagen',
  'Mercedes-Benz',
  'BMW',
  'Audi',
  'Lada',
  'Китайские марки',
];
