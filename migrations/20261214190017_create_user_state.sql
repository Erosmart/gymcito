-- create user state
--
-- Gymcito guarda el estado completo de cada usuario (perfil, informe de antropometría,
-- rutinas, sesiones con sus series, mediciones y registros de proteína) como un documento
-- jsonb por usuario. La app funciona sin conexión con una copia en localStorage y sincroniza
-- este documento cuando hay red; `revision` sirve para detectar escrituras desde otro dispositivo.
--
-- Seguridad: cada fila es de un solo usuario (owner_id = auth.uid()). Nadie más la lee ni la
-- escribe, y un visitante sin sesión (anon) no tiene ningún permiso sobre la tabla.

create table public.user_state (
  owner_id   text primary key default auth.uid()
             references auth."user"(id) on delete cascade,
  state      jsonb not null,
  revision   bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint user_state_is_object check (jsonb_typeof(state) = 'object')
);

alter table public.user_state enable row level security;

create policy "user_state_select_own" on public.user_state for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "user_state_insert_own" on public.user_state for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "user_state_update_own" on public.user_state for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "user_state_delete_own" on public.user_state for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.user_state to authenticated;
