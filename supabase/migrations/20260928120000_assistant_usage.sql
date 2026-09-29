-- Дневной лимит ассистента: один вызов нейросети — одна единица в assistant_usage.
--
-- Считает только Edge Function `assistant` ключом service_role. Приложению функция недоступна:
-- иначе лимит можно было бы обойти, просто не вызывая её, или исчерпать чужой.

-- С 2026 года новые таблицы не открываются ролям автоматически (changelog Supabase
-- «Tables not exposed to Data API automatically»), service_role в том числе. Выдаём явно
-- ровно то, что нужно счётчику.
grant select, insert, update on public.assistant_usage to service_role;

-- Увеличивает счётчик пользователя за сегодняшний день и возвращает новое значение.
-- Если лимит уже исчерпан, строка не меняется и возвращается null.
--
-- Всё делает один оператор INSERT … ON CONFLICT: два одновременных запроса не проскочат
-- лимит, как проскочили бы «прочитать, сравнить, записать» по отдельности.
-- День считается по времени Казахстана, чтобы лимит обновлялся в полночь по-местному.
create or replace function public.use_assistant_request(p_user uuid, p_limit integer)
returns integer
language sql
security invoker
set search_path = ''
as $$
  insert into public.assistant_usage as usage (user_id, day, requests)
  values (p_user, (now() at time zone 'Asia/Almaty')::date, 1)
  on conflict (user_id, day) do update
    set requests = usage.requests + 1
    where usage.requests < p_limit
  returning usage.requests;
$$;

-- Postgres по умолчанию разрешает вызывать новую функцию всем (PUBLIC) — закрываем.
revoke all on function public.use_assistant_request(uuid, integer) from public, anon, authenticated;
grant execute on function public.use_assistant_request(uuid, integer) to service_role;
