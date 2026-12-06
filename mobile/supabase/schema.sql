-- Car Check — этап 1: профили и заявки.
-- Вставьте весь файл в Supabase: SQL Editor → New query → Run.

-- ---------- Профили ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('customer', 'mechanic', 'admin')),
  full_name text not null check (char_length(full_name) between 2 and 80),
  city text not null,
  phone text not null check (phone ~ '^\+7\d{10}$'),
  personal_data_consent_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Пользователь видит и редактирует только свой профиль.
create policy "profiles: read own"
  on public.profiles for select
  using (id = auth.uid());

-- Роль admin нельзя выдать себе из приложения — только вручную в панели Supabase.
create policy "profiles: insert own"
  on public.profiles for insert
  with check (id = auth.uid() and role in ('customer', 'mechanic'));

create policy "profiles: update own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role in ('customer', 'mechanic'));

-- Админ видит все профили.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create policy "profiles: admin reads all"
  on public.profiles for select
  using (public.is_admin());

-- ---------- Заявки ----------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  car_title text not null check (char_length(car_title) between 2 and 120),
  listing_url text,
  city text not null,
  address text not null,
  lat double precision not null check (lat between 40 and 56),
  lng double precision not null check (lng between 46 and 88),
  scheduled_at timestamptz not null,
  price integer not null check (price between 5000 and 200000),
  comment text check (char_length(comment) <= 500),
  status text not null default 'new'
    check (status in ('new', 'has_offers', 'assigned', 'on_the_way', 'arrived',
                      'inspecting', 'report_ready', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists orders_city_status_idx on public.orders (city, status);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);

alter table public.orders enable row level security;

-- Заказчик создаёт заявки только от своего имени и только в статусе "new".
create policy "orders: customer inserts own"
  on public.orders for insert
  with check (
    customer_id = auth.uid()
    and status = 'new'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer')
  );

create policy "orders: customer reads own"
  on public.orders for select
  using (customer_id = auth.uid());

-- Заказчик может только отменить свою заявку.
create policy "orders: customer cancels own"
  on public.orders for update
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid() and status = 'cancelled');

-- Механик видит новые заявки в своём городе (понадобится на этапе 2).
create policy "orders: mechanic reads new in city"
  on public.orders for select
  using (
    status in ('new', 'has_offers')
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'mechanic' and p.city = orders.city
    )
  );

create policy "orders: admin reads all"
  on public.orders for select
  using (public.is_admin());

-- ---------- Права для вошедших пользователей ----------
-- Новые проекты Supabase не выдают права на таблицы автоматически.
-- Что именно можно читать и менять, всё равно решают политики RLS выше.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.orders to authenticated;
grant execute on function public.is_admin() to authenticated;
