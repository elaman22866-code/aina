-- Товары от пользователей: человек сфотографировал состав товара, которого нет в каталоге, и, войдя
-- в аккаунт, поделился им. Заявка ждёт проверки (status = 'new'); модератор ставит 'approved' или
-- 'rejected' в Table Editor, одобренные забирает в базу товаров kz-food-db/import_submissions.py.

create table public.product_submissions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barcode text check (barcode is null or char_length(barcode) <= 32),
  name text check (name is null or char_length(name) <= 200),
  ingredients_text text not null check (char_length(ingredients_text) between 10 and 5000),
  lang text not null default 'ru' check (lang in ('ru', 'kk', 'en')),
  status text not null default 'new' check (status in ('new', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

comment on table public.product_submissions is
  'Составы товаров от пользователей. Модерация — колонка status в Table Editor (ключом владельца проекта).';

create index product_submissions_status on public.product_submissions (status, created_at);

alter table public.product_submissions enable row level security;

-- Человек видит и удаляет только свои заявки, создаёт — только новые и только от своего имени.
-- Менять заявку (и её статус) из приложения нельзя: статус ставит модератор.
create policy "Свои заявки видны" on public.product_submissions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Своя заявка создаётся" on public.product_submissions
  for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'new');

create policy "Своя заявка удаляется" on public.product_submissions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.product_submissions to authenticated;
