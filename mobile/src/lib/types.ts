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
  car_title: string;
  listing_url: string | null;
  city: string;
  address: string;
  lat: number;
  lng: number;
  scheduled_at: string;
  price: number;
  comment: string | null;
  status: OrderStatus;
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
