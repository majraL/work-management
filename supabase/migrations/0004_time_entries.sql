-- Time tracking: per-company switch + work log entries (day · hours · description).

alter table public.companies
  add column if not exists track_time boolean not null default false;

create table if not exists public.time_entries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id   uuid not null references public.projects (id) on delete cascade,
  task_id      uuid references public.tasks (id) on delete set null,
  work_date    date not null default current_date,
  hours        numeric(5,2) not null check (hours > 0 and hours <= 24),
  description  text not null default '' check (char_length(description) <= 500),
  created_at   timestamptz not null default now()
);

create index if not exists time_entries_user_date_idx on public.time_entries (user_id, work_date desc);
create index if not exists time_entries_project_idx on public.time_entries (project_id);
create index if not exists time_entries_task_idx on public.time_entries (task_id);

alter table public.time_entries enable row level security;

drop policy if exists "own time entries" on public.time_entries;
create policy "own time entries" on public.time_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid()))
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid())))
  );

grant select, insert, update, delete on public.time_entries to authenticated;
revoke truncate on public.time_entries from anon, authenticated;

do $$
begin
  alter publication supabase_realtime add table public.time_entries;
exception when duplicate_object then null;
end $$;

-- Netiva logs hours.
update public.companies set track_time = true where name = 'Netiva';
