-- Work Management: initial schema
-- Run this once in Supabase → SQL Editor (or with `supabase db push`).

create extension if not exists "pgcrypto";

-- Projects ---------------------------------------------------------------
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  color       text not null default '#6366f1',
  position    integer not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists projects_user_idx on public.projects (user_id, archived, position);

-- Tasks ------------------------------------------------------------------
-- priority: 1 = high, 2 = medium, 3 = low, 4 = none
create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id    uuid references public.projects (id) on delete cascade, -- null = Inbox
  title         text not null check (char_length(title) between 1 and 500),
  notes         text not null default '',
  priority      smallint not null default 4 check (priority between 1 and 4),
  due_date      date,
  done          boolean not null default false,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists tasks_user_open_idx on public.tasks (user_id, done, due_date, priority);
create index if not exists tasks_project_idx   on public.tasks (project_id);

create or replace function public.touch_task()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.done and not coalesce(old.done, false) then
    new.completed_at := now();
  elsif not new.done then
    new.completed_at := null;
  end if;
  return new;
end $$;

drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_task();

-- Row Level Security: every user sees only their own data -----------------
alter table public.projects enable row level security;
alter table public.tasks    enable row level security;

drop policy if exists "own projects" on public.projects;
create policy "own projects" on public.projects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      project_id is null
      or exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid()))
    )
  );

-- Realtime: phone and desktop update each other live ----------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.projects;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.tasks;
  exception when duplicate_object then null;
  end;
end $$;
