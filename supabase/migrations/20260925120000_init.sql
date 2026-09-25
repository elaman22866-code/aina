-- Схема аккаунта «Состав»: профиль, история сканов, избранное и счётчик запросов к ассистенту.
--
-- Правила, которые здесь соблюдены (чек-лист Supabase по безопасности):
--   * RLS включён на каждой таблице в схеме public;
--   * у каждой политики есть TO authenticated И проверка владельца — роли мало, нужен auth.uid();
--   * у UPDATE есть и USING, и WITH CHECK, иначе чужой user_id можно было бы себе присвоить;
--   * auth.uid() завёрнут в (select ...) — Postgres вычисляет его один раз на запрос, а не на строку;
--   * функция триггера живёт в непубличной схеме private: SECURITY DEFINER в public был бы
--     вызываемым из Data API любым пользователем.

create schema if not exists private;

-- ---------------------------------------------------------------- профиль

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  lang text not null default 'ru' check (lang in ('ru', 'kk', 'en')),
  allergens text[] not null default '{}',
  diets text[] not null default '{}',
  avoid text[] not null default '{}',
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  -- Спор телефона и облака решается по этому времени, поэтому его ставит приложение, а не now().
  updated_at timestamptz not null default now()
);

comment on column public.profiles.allergens is 'Данные о здоровье: видны только владельцу строки.';

alter table public.profiles enable row level security;

create policy "Свой профиль виден" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "Свой профиль создаётся" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "Свой профиль меняется" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Свой профиль удаляется" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = id);

-- ---------------------------------------------------------------- история сканов

create table public.scans (
  -- Идентификатор придумывает телефон: скан сохраняется офлайн и уезжает наверх позже.
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  barcode text,
  name text,
  score integer,
  risk text,
  -- Как получен скан: 'barcode' или 'photo'. В приложении это поле называется mode.
  mode text,
  scanned_at timestamptz not null default now()
);

create index scans_user_time on public.scans (user_id, scanned_at desc);

alter table public.scans enable row level security;

create policy "Свои сканы видны" on public.scans
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Свои сканы добавляются" on public.scans
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Свои сканы меняются" on public.scans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Свои сканы удаляются" on public.scans
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- избранное

create table public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  barcode text not null,
  name text,
  added_at timestamptz not null default now(),
  primary key (user_id, barcode)
);

alter table public.favorites enable row level security;

create policy "Своё избранное видно" on public.favorites
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Своё избранное добавляется" on public.favorites
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Своё избранное меняется" on public.favorites
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Своё избранное удаляется" on public.favorites
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- лимит ассистента

create table public.assistant_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  requests integer not null default 0,
  primary key (user_id, day)
);

alter table public.assistant_usage enable row level security;

-- Счётчик пользователь только читает: иначе дневной лимит обнулялся бы одним запросом из приложения.
-- Увеличивает его Edge Function ключом service_role — он RLS не проходит, а обходит.
create policy "Свой расход виден" on public.assistant_usage
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- профиль при регистрации

-- Пустая строка профиля появляется сразу после регистрации, чтобы приложению не приходилось
-- её создавать. updated_at = начало эпохи: такой профиль всегда проигрывает слияние настройкам
-- с телефона, даже если человек успел их поменять до входа.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, updated_at)
  values (new.id, to_timestamp(0))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- доступ через Data API

-- Новые таблицы не всегда открыты для REST автоматически. Роль anon не получает ничего:
-- всё в этих таблицах принадлежит конкретному вошедшему пользователю.
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.scans to authenticated;
grant select, insert, update, delete on public.favorites to authenticated;
grant select on public.assistant_usage to authenticated;
