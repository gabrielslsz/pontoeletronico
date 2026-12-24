-- ============================================================================
-- Ponto Eletrônico Pessoal — Schema Supabase / PostgreSQL
-- Cole este arquivo completo no SQL Editor do Supabase e clique em "Run".
-- Seguro para reexecutar (usa IF NOT EXISTS / DROP POLICY IF EXISTS).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Escala Padrão Semanal
-- ----------------------------------------------------------------------------
create table if not exists public.schedules (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references auth.users(id) on delete cascade,
  area            text        not null check (char_length(btrim(area)) > 0),
  dia_semana      int[]       not null default '{}'::int[] check (dia_semana <@ array[0,1,2,3,4,5,6]::int[]),
  hora_inicio     time        not null,
  hora_fim        time        not null,
  tolerancia_min  int         not null default 10 check (tolerancia_min between 0 and 120),
  tipo_limite     text        not null default 'rigido' check (tipo_limite in ('rigido', 'flexivel')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint chk_schedules_horario check (hora_fim > hora_inicio)
);

create index if not exists schedules_user_id_idx on public.schedules (user_id);

-- ----------------------------------------------------------------------------
-- 2. Registros de Ponto
-- ----------------------------------------------------------------------------
create table if not exists public.time_logs (
  id                     uuid        primary key default gen_random_uuid(),
  user_id                uuid        not null references auth.users(id) on delete cascade,
  data                   date        not null,
  schedule_id            uuid        references public.schedules(id) on delete set null,
  area                   text        not null,
  entrada_real           timestamptz not null,
  saida_real             timestamptz,
  pausas                 jsonb       not null default '[]'::jsonb check (jsonb_typeof(pausas) = 'array'),
  status                 text        not null default 'em_andamento'
                         check (status in ('no_horario', 'atraso', 'hora_extra', 'em_andamento')),
  hora_extra_autorizada  boolean     not null default false,
  nota_parada            text        not null default '',
  -- Snapshot do bloco planejado no momento da entrada (preserva o histórico
  -- mesmo que a escala padrão seja editada ou excluída depois).
  previsto_inicio        time,
  previsto_fim           time,
  tolerancia_min         int,
  tipo_limite            text        check (tipo_limite is null or tipo_limite in ('rigido', 'flexivel')),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint chk_time_logs_saida check (saida_real is null or saida_real >= entrada_real)
);

-- Garante no banco a regra "sem sobreposição": no máximo 1 ponto aberto por usuário.
create unique index if not exists time_logs_one_active_per_user
  on public.time_logs (user_id)
  where saida_real is null;

create index if not exists time_logs_user_data_idx
  on public.time_logs (user_id, data desc, entrada_real desc);

-- ----------------------------------------------------------------------------
-- 3. Modo Dia Atípico (override de horários apenas para uma data)
-- ----------------------------------------------------------------------------
create table if not exists public.atypical_days (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users(id) on delete cascade,
  data       date        not null,
  blocks     jsonb       not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, data)
);

-- ----------------------------------------------------------------------------
-- 4. Atualização automática de updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_schedules_updated_at on public.schedules;
create trigger trg_schedules_updated_at before update on public.schedules
  for each row execute function public.set_updated_at();

drop trigger if exists trg_time_logs_updated_at on public.time_logs;
create trigger trg_time_logs_updated_at before update on public.time_logs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_atypical_days_updated_at on public.atypical_days;
create trigger trg_atypical_days_updated_at before update on public.atypical_days
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) — cada usuário acessa somente seus próprios dados
-- ----------------------------------------------------------------------------
alter table public.schedules     enable row level security;
alter table public.time_logs     enable row level security;
alter table public.atypical_days enable row level security;

-- schedules
drop policy if exists "schedules_select_own" on public.schedules;
create policy "schedules_select_own" on public.schedules
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "schedules_insert_own" on public.schedules;
create policy "schedules_insert_own" on public.schedules
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "schedules_update_own" on public.schedules;
create policy "schedules_update_own" on public.schedules
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "schedules_delete_own" on public.schedules;
create policy "schedules_delete_own" on public.schedules
  for delete to authenticated using (auth.uid() = user_id);

-- time_logs
drop policy if exists "time_logs_select_own" on public.time_logs;
create policy "time_logs_select_own" on public.time_logs
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "time_logs_insert_own" on public.time_logs;
create policy "time_logs_insert_own" on public.time_logs
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "time_logs_update_own" on public.time_logs;
create policy "time_logs_update_own" on public.time_logs
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "time_logs_delete_own" on public.time_logs;
create policy "time_logs_delete_own" on public.time_logs
  for delete to authenticated using (auth.uid() = user_id);

-- atypical_days
drop policy if exists "atypical_days_select_own" on public.atypical_days;
create policy "atypical_days_select_own" on public.atypical_days
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "atypical_days_insert_own" on public.atypical_days;
create policy "atypical_days_insert_own" on public.atypical_days
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "atypical_days_update_own" on public.atypical_days;
create policy "atypical_days_update_own" on public.atypical_days
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "atypical_days_delete_own" on public.atypical_days;
create policy "atypical_days_delete_own" on public.atypical_days
  for delete to authenticated using (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.schedules, public.time_logs, public.atypical_days to authenticated;

-- ============================================================================
-- Nota: a escala de exemplo (5 blocos) é inserida automaticamente no primeiro
-- login de cada conta pelo aplicativo, somente se a conta estiver vazia.
-- ============================================================================
