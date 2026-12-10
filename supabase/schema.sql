-- SpendWise Database Schema for Supabase Postgres
-- Run this script once in your Supabase Dashboard -> SQL Editor

create extension if not exists pgcrypto;

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'SpendWise User',
  email text not null,
  role text not null default 'SpendWise Member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- 2. Transactions
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  merchant text not null,
  amount numeric(12,2) not null check (amount > 0),
  type text not null check (type in ('expense', 'income')),
  category text not null default 'Others',
  date date not null default current_date,
  note text not null default '',
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, date desc);

alter table public.transactions enable row level security;

drop policy if exists "Users can view own transactions" on public.transactions;
create policy "Users can view own transactions"
  on public.transactions for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions"
  on public.transactions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions"
  on public.transactions for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own transactions" on public.transactions;
create policy "Users can delete own transactions"
  on public.transactions for delete
  using (auth.uid() = user_id);

-- 3. Budgets (per user)
create table if not exists public.budgets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_limit numeric(12,2) not null default 25000,
  category_limits jsonb not null default '{
    "Food": 4500,
    "Shopping": 4000,
    "Travel": 2500,
    "Bills": 3500,
    "Entertainment": 2000,
    "Education": 2500,
    "Healthcare": 1500,
    "Groceries": 3500,
    "Others": 1000
  }'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.budgets enable row level security;

drop policy if exists "Users can view own budgets" on public.budgets;
create policy "Users can view own budgets"
  on public.budgets for select
  using (auth.uid() = user_id);

drop policy if exists "Users can upsert own budgets" on public.budgets;
create policy "Users can upsert own budgets"
  on public.budgets for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own budgets" on public.budgets;
create policy "Users can update own budgets"
  on public.budgets for update
  using (auth.uid() = user_id);

-- 4. User Settings
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  currency text not null default 'INR',
  theme text not null default 'light',
  alert_threshold integer not null default 80,
  email_alerts_enabled boolean not null default true,
  email_alert_type text not null default 'planning_and_exceeded',
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "Users can view own settings" on public.user_settings;
create policy "Users can view own settings"
  on public.user_settings for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own settings" on public.user_settings;
create policy "Users can insert own settings"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own settings" on public.user_settings;
create policy "Users can update own settings"
  on public.user_settings for update
  using (auth.uid() = user_id);

-- 5. Email Alert Logs
create table if not exists public.email_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text not null,
  subject text not null,
  body text not null,
  scope text,
  alert_category text,
  alert_title text,
  delivery_status text not null check (delivery_status in ('sending', 'sent', 'failed')),
  provider text,
  message_id text,
  error_message text,
  sent_at timestamptz not null default now()
);

create index if not exists idx_email_alerts_user_sent
  on public.email_alerts (user_id, sent_at desc);

alter table public.email_alerts enable row level security;

drop policy if exists "Users can view own email alerts" on public.email_alerts;
create policy "Users can view own email alerts"
  on public.email_alerts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own email alerts" on public.email_alerts;
create policy "Users can insert own email alerts"
  on public.email_alerts for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own email alerts" on public.email_alerts;
create policy "Users can update own email alerts"
  on public.email_alerts for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own email alerts" on public.email_alerts;
create policy "Users can delete own email alerts"
  on public.email_alerts for delete
  using (auth.uid() = user_id);

-- 6. In-App Budget Threshold Notifications (50%, 80%, 100%)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_key text not null,
  title text not null,
  message text not null,
  category text not null default 'Overall Monthly Budget',
  threshold_level integer not null default 100,
  alert_type text not null default 'threshold_100',
  email_status text not null default 'not_sent'
    check (email_status in ('sent', 'failed', 'skipped_unverified_domain', 'disabled', 'not_sent')),
  email_error text,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, alert_key)
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
  on public.notifications for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own notifications" on public.notifications;
create policy "Users can insert own notifications"
  on public.notifications for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own notifications" on public.notifications;
create policy "Users can delete own notifications"
  on public.notifications for delete
  using (auth.uid() = user_id);

-- 7. Auto-initialize profile, budgets, and settings when a new user registers
create or replace function public.handle_new_spendwise_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'SpendWise Member')
  )
  on conflict (id) do nothing;

  insert into public.budgets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_spendwise_user();

-- 8. Ensure authenticated role has required table privileges (protected by RLS)
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update on public.budgets to authenticated;
grant select, insert, update on public.user_settings to authenticated;
grant select, insert, update, delete on public.email_alerts to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
