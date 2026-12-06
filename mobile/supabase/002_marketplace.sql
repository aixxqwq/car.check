-- Car Check — этапы 2+: отклики механиков, каталог, чат, трекинг, отчёт, отзывы, жалобы.
-- Выполнять после schema.sql. Все действия, меняющие статус заказа, идут через функции:
-- так нельзя "перепрыгнуть" статус или подставить чужой id.

-- ===================== Заявки: новые поля =====================
alter table public.orders add column if not exists mechanic_id uuid references public.profiles (id);
alter table public.orders add column if not exists final_price integer;
alter table public.orders add column if not exists invited_mechanic_id uuid references public.profiles (id);
alter table public.orders add column if not exists cancel_reason text;
alter table public.orders add column if not exists cancelled_by uuid references public.profiles (id);
alter table public.orders add column if not exists updated_at timestamptz not null default now();

create index if not exists orders_mechanic_idx on public.orders (mechanic_id, created_at desc);

-- Заказчик больше не меняет заявку напрямую — только через функции ниже.
drop policy if exists "orders: customer cancels own" on public.orders;
revoke update on public.orders from authenticated;

-- Заказчик не может сам назначить механика или итоговую цену при создании.
drop policy if exists "orders: customer inserts own" on public.orders;
create policy "orders: customer inserts own"
  on public.orders for insert
  with check (
    customer_id = auth.uid()
    and status = 'new'
    and mechanic_id is null
    and final_price is null
    and cancel_reason is null
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer')
  );

create policy "orders: mechanic reads assigned"
  on public.orders for select
  using (mechanic_id = auth.uid());

-- ===================== Вспомогательные функции =====================
create or replace function public.is_order_party(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id and (o.customer_id = auth.uid() or o.mechanic_id = auth.uid())
  );
$$;

-- ===================== Профили механиков =====================
create table if not exists public.mechanic_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  bio text check (char_length(bio) <= 600),
  experience_years integer check (experience_years between 0 and 60),
  brands text[] not null default '{}',
  price_from integer check (price_from between 0 and 200000),
  verified boolean not null default false,
  rating_avg numeric(3, 2) not null default 0,
  reviews_count integer not null default 0,
  completed_count integer not null default 0,
  subscription_until date,
  created_at timestamptz not null default now()
);

alter table public.mechanic_profiles enable row level security;

create policy "mechanic_profiles: read"
  on public.mechanic_profiles for select to authenticated
  using (true);

create policy "mechanic_profiles: insert own"
  on public.mechanic_profiles for insert
  with check (
    id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'mechanic')
  );

create policy "mechanic_profiles: update own"
  on public.mechanic_profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- Механик может менять только описание, опыт, марки и цену.
-- "Проверен", рейтинг и подписку меняют только функции и админ.
grant select on public.mechanic_profiles to authenticated;
grant insert (id, bio, experience_years, brands, price_from) on public.mechanic_profiles to authenticated;
grant update (bio, experience_years, brands, price_from) on public.mechanic_profiles to authenticated;

-- Публичная карточка механика: без телефона.
create or replace view public.mechanic_cards as
  select
    p.id, p.full_name, p.city,
    m.bio, m.experience_years, m.brands, m.price_from, m.verified,
    m.rating_avg, m.reviews_count, m.completed_count, m.created_at
  from public.profiles p
  join public.mechanic_profiles m on m.id = p.id
  where p.role = 'mechanic';

revoke all on public.mechanic_cards from anon;
grant select on public.mechanic_cards to authenticated;

-- ===================== Отклики механиков =====================
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  mechanic_id uuid not null references public.profiles (id) on delete cascade,
  price integer not null check (price between 5000 and 200000),
  message text check (char_length(message) <= 300),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, mechanic_id)
);

create index if not exists offers_order_idx on public.offers (order_id);

alter table public.offers enable row level security;

create policy "offers: read own or for own order"
  on public.offers for select
  using (
    mechanic_id = auth.uid()
    or exists (select 1 from public.orders o where o.id = offers.order_id and o.customer_id = auth.uid())
    or public.is_admin()
  );

grant select on public.offers to authenticated;

-- ===================== Чат =====================
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  flagged boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists messages_order_idx on public.messages (order_id, created_at);

alter table public.messages enable row level security;

create or replace function public.order_chat_open(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and o.mechanic_id is not null
      and o.status in ('assigned', 'on_the_way', 'arrived', 'inspecting', 'report_ready', 'completed')
      and (o.customer_id = auth.uid() or o.mechanic_id = auth.uid())
  );
$$;

create policy "messages: parties and admin read"
  on public.messages for select
  using (public.is_order_party(order_id) or public.is_admin());

create policy "messages: parties write"
  on public.messages for insert
  with check (sender_id = auth.uid() and public.order_chat_open(order_id));

-- Помечаем сообщения, где пытаются передать номер телефона (видно админу).
create or replace function public.flag_message()
returns trigger
language plpgsql
as $$
begin
  new.flagged := new.body ~ '(\+?7|8)[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}';
  return new;
end;
$$;

drop trigger if exists messages_flag on public.messages;
create trigger messages_flag before insert on public.messages
  for each row execute function public.flag_message();

grant select on public.messages to authenticated;
grant insert (order_id, sender_id, body) on public.messages to authenticated;

-- ===================== Геопозиция механика =====================
create table if not exists public.locations (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  mechanic_id uuid not null references public.profiles (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);

create index if not exists locations_order_idx on public.locations (order_id, created_at desc);

alter table public.locations enable row level security;

-- Писать координаты можно только во время поездки по своему заказу.
create policy "locations: assigned mechanic writes while active"
  on public.locations for insert
  with check (
    mechanic_id = auth.uid()
    and exists (
      select 1 from public.orders o
      where o.id = locations.order_id
        and o.mechanic_id = auth.uid()
        and o.status in ('on_the_way', 'arrived')
    )
  );

create policy "locations: parties and admin read"
  on public.locations for select
  using (public.is_order_party(order_id) or public.is_admin());

grant select on public.locations to authenticated;
grant insert (order_id, mechanic_id, lat, lng) on public.locations to authenticated;

create or replace view public.latest_locations with (security_invoker = true) as
  select distinct on (order_id) order_id, mechanic_id, lat, lng, created_at
  from public.locations
  order by order_id, created_at desc;

grant select on public.latest_locations to authenticated;

-- ===================== Отчёт механика =====================
create table if not exists public.reports (
  order_id uuid primary key references public.orders (id) on delete cascade,
  mechanic_id uuid not null references public.profiles (id) on delete cascade,
  checklist jsonb not null default '{}'::jsonb,
  verdict text not null check (verdict in ('recommend', 'caution', 'not_recommend')),
  summary text check (char_length(summary) <= 2000),
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

create policy "reports: parties and admin read"
  on public.reports for select
  using (public.is_order_party(order_id) or public.is_admin());

grant select on public.reports to authenticated;

-- ===================== Отзывы =====================
create table if not exists public.reviews (
  order_id uuid primary key references public.orders (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  mechanic_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  text text check (char_length(text) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists reviews_mechanic_idx on public.reviews (mechanic_id, created_at desc);

alter table public.reviews enable row level security;

create policy "reviews: read"
  on public.reviews for select to authenticated
  using (true);

grant select on public.reviews to authenticated;

-- ===================== Жалобы и SOS =====================
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id) on delete set null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'complaint' check (kind in ('complaint', 'sos')),
  body text check (char_length(body) <= 1000),
  lat double precision,
  lng double precision,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

alter table public.complaints enable row level security;

create policy "complaints: author writes"
  on public.complaints for insert
  with check (
    author_id = auth.uid()
    and (order_id is null or public.is_order_party(order_id))
  );

create policy "complaints: author and admin read"
  on public.complaints for select
  using (author_id = auth.uid() or public.is_admin());

grant select on public.complaints to authenticated;
grant insert (order_id, author_id, kind, body, lat, lng) on public.complaints to authenticated;

-- ===================== Функции действий =====================

-- Механик откликается на заявку (своя цена или цена заказчика).
create or replace function public.make_offer(p_order_id uuid, p_price integer, p_message text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_city text;
  v_offer_id uuid;
  v_existing public.offers;
begin
  select city into v_city from public.profiles where id = auth.uid() and role = 'mechanic';
  if v_city is null then raise exception 'only_mechanics'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'order_not_found'; end if;
  if v_order.status not in ('new', 'has_offers') then raise exception 'order_closed'; end if;
  if v_order.city <> v_city then raise exception 'other_city'; end if;
  if p_price < 5000 or p_price > 200000 then raise exception 'bad_price'; end if;

  select * into v_existing from public.offers where order_id = p_order_id and mechanic_id = auth.uid();
  if v_existing.id is not null then
    update public.offers
      set price = p_price, message = p_message, status = 'pending', updated_at = now()
      where id = v_existing.id
      returning id into v_offer_id;
  else
    insert into public.offers (order_id, mechanic_id, price, message)
      values (p_order_id, auth.uid(), p_price, p_message)
      returning id into v_offer_id;
  end if;

  update public.orders set status = 'has_offers', updated_at = now() where id = p_order_id;
  return v_offer_id;
end;
$$;

create or replace function public.withdraw_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
begin
  update public.offers set status = 'withdrawn', updated_at = now()
    where id = p_offer_id and mechanic_id = auth.uid() and status = 'pending'
    returning order_id into v_order_id;
  if v_order_id is null then raise exception 'not_allowed'; end if;

  update public.orders set status = 'new', updated_at = now()
    where id = v_order_id and status = 'has_offers'
      and not exists (select 1 from public.offers where order_id = v_order_id and status = 'pending');
end;
$$;

-- Заказчик принимает отклик: механик назначен, остальные отклонены.
create or replace function public.accept_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.offers;
  v_order public.orders;
begin
  select * into v_offer from public.offers where id = p_offer_id for update;
  if v_offer.id is null or v_offer.status <> 'pending' then raise exception 'offer_unavailable'; end if;

  select * into v_order from public.orders where id = v_offer.order_id for update;
  if v_order.customer_id <> auth.uid() then raise exception 'not_allowed'; end if;
  if v_order.status not in ('new', 'has_offers') then raise exception 'order_closed'; end if;

  update public.offers set status = 'accepted', updated_at = now() where id = v_offer.id;
  update public.offers set status = 'rejected', updated_at = now()
    where order_id = v_order.id and id <> v_offer.id and status = 'pending';
  update public.orders
    set mechanic_id = v_offer.mechanic_id, final_price = v_offer.price,
        status = 'assigned', updated_at = now()
    where id = v_order.id;
end;
$$;

create or replace function public.reject_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
begin
  update public.offers o set status = 'rejected', updated_at = now()
    from public.orders r
    where o.id = p_offer_id and o.status = 'pending'
      and r.id = o.order_id and r.customer_id = auth.uid()
    returning o.order_id into v_order_id;
  if v_order_id is null then raise exception 'not_allowed'; end if;

  update public.orders set status = 'new', updated_at = now()
    where id = v_order_id and status = 'has_offers'
      and not exists (select 1 from public.offers where order_id = v_order_id and status = 'pending');
end;
$$;

-- Смена статуса по шагам. Механик: выехал → на месте → проверяю. Заказчик: завершить.
create or replace function public.advance_order(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_ok boolean := false;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'order_not_found'; end if;

  if v_order.mechanic_id = auth.uid() then
    v_ok := (v_order.status = 'assigned' and p_status = 'on_the_way')
         or (v_order.status = 'on_the_way' and p_status = 'arrived')
         or (v_order.status = 'arrived' and p_status = 'inspecting');
  elsif v_order.customer_id = auth.uid() then
    v_ok := (v_order.status = 'report_ready' and p_status = 'completed');
  end if;

  if not v_ok then raise exception 'bad_transition'; end if;

  update public.orders set status = p_status, updated_at = now() where id = p_order_id;

  if p_status = 'completed' then
    update public.mechanic_profiles set completed_count = completed_count + 1 where id = v_order.mechanic_id;
  end if;
end;
$$;

-- Отмена. Заказчик — до начала проверки. Механик — до начала проверки, заявка снова открывается.
create or replace function public.cancel_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'order_not_found'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;

  if v_order.customer_id = auth.uid() then
    if v_order.status not in ('new', 'has_offers', 'assigned', 'on_the_way') then
      raise exception 'too_late';
    end if;
    update public.orders
      set status = 'cancelled', cancel_reason = p_reason, cancelled_by = auth.uid(), updated_at = now()
      where id = p_order_id;
    update public.offers set status = 'rejected', updated_at = now()
      where order_id = p_order_id and status = 'pending';
  elsif v_order.mechanic_id = auth.uid() then
    if v_order.status not in ('assigned', 'on_the_way', 'arrived') then raise exception 'too_late'; end if;
    update public.offers set status = 'withdrawn', updated_at = now()
      where order_id = p_order_id and mechanic_id = auth.uid();
    update public.orders
      set status = 'new', mechanic_id = null, final_price = null,
          cancel_reason = p_reason, cancelled_by = auth.uid(), updated_at = now()
      where id = p_order_id;
  else
    raise exception 'not_allowed';
  end if;
end;
$$;

-- Механик сдаёт отчёт — заявка переходит в "Отчёт готов".
create or replace function public.submit_report(
  p_order_id uuid, p_checklist jsonb, p_verdict text, p_summary text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.mechanic_id is distinct from auth.uid() then raise exception 'not_allowed'; end if;
  if v_order.status <> 'inspecting' then raise exception 'bad_transition'; end if;

  insert into public.reports (order_id, mechanic_id, checklist, verdict, summary)
    values (p_order_id, auth.uid(), coalesce(p_checklist, '{}'::jsonb), p_verdict, p_summary);

  update public.orders set status = 'report_ready', updated_at = now() where id = p_order_id;
end;
$$;

-- Отзыв после завершения — пересчитываем рейтинг механика.
create or replace function public.leave_review(p_order_id uuid, p_rating integer, p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id;
  if v_order.customer_id is distinct from auth.uid() then raise exception 'not_allowed'; end if;
  if v_order.status <> 'completed' then raise exception 'bad_transition'; end if;

  insert into public.reviews (order_id, customer_id, mechanic_id, rating, text)
    values (p_order_id, auth.uid(), v_order.mechanic_id, p_rating, nullif(trim(p_text), ''));

  update public.mechanic_profiles m
    set rating_avg = s.avg_rating, reviews_count = s.cnt
    from (
      select round(avg(rating)::numeric, 2) as avg_rating, count(*)::int as cnt
      from public.reviews where mechanic_id = v_order.mechanic_id
    ) s
    where m.id = v_order.mechanic_id;
end;
$$;

-- Контакт второй стороны: только после выбора механика и до завершения.
create or replace function public.get_order_contact(p_order_id uuid)
returns table (full_name text, phone text, role text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_other uuid;
begin
  select * into v_order from public.orders where id = p_order_id;
  if v_order.id is null
     or v_order.status not in ('assigned', 'on_the_way', 'arrived', 'inspecting', 'report_ready') then
    return;
  end if;

  if v_order.customer_id = auth.uid() then
    v_other := v_order.mechanic_id;
  elsif v_order.mechanic_id = auth.uid() then
    v_other := v_order.customer_id;
  else
    return;
  end if;

  return query select p.full_name, p.phone, p.role from public.profiles p where p.id = v_other;
end;
$$;

-- Админ: отметить механика проверенным.
create or replace function public.set_mechanic_verified(p_mechanic_id uuid, p_verified boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  update public.mechanic_profiles set verified = p_verified where id = p_mechanic_id;
end;
$$;

create or replace function public.resolve_complaint(p_complaint_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  update public.complaints set status = 'resolved' where id = p_complaint_id;
end;
$$;

-- Функции доступны только вошедшим пользователям.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.is_order_party(uuid)',
    'public.order_chat_open(uuid)',
    'public.make_offer(uuid, integer, text)',
    'public.withdraw_offer(uuid)',
    'public.accept_offer(uuid)',
    'public.reject_offer(uuid)',
    'public.advance_order(uuid, text)',
    'public.cancel_order(uuid, text)',
    'public.submit_report(uuid, jsonb, text, text)',
    'public.leave_review(uuid, integer, text)',
    'public.get_order_contact(uuid)',
    'public.set_mechanic_verified(uuid, boolean)',
    'public.resolve_complaint(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ===================== Realtime =====================
do $$
declare
  t text;
begin
  foreach t in array array['orders', 'offers', 'messages', 'locations'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
