-- Companies (clients) group projects: company → projects → tasks.

create table if not exists public.companies (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  color       text not null default '#6366f1',
  position    integer not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists companies_user_idx on public.companies (user_id, archived, position);

alter table public.projects
  add column if not exists company_id uuid references public.companies (id) on delete cascade;

create index if not exists projects_company_idx on public.projects (company_id);

alter table public.companies enable row level security;

drop policy if exists "own companies" on public.companies;
create policy "own companies" on public.companies
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A project may only point at one of your own companies.
drop policy if exists "own projects" on public.projects;
create policy "own projects" on public.projects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      company_id is null
      or exists (select 1 from public.companies c where c.id = company_id and c.user_id = (select auth.uid()))
    )
  );

grant select, insert, update, delete on public.companies to authenticated;
revoke truncate on public.companies from anon, authenticated;

do $$
begin
  alter publication supabase_realtime add table public.companies;
exception when duplicate_object then null;
end $$;
