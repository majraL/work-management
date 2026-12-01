-- Delegate tasks to Claude: each company links its Claude Project; tasks remember when they were handed off.

alter table public.companies
  add column if not exists claude_project_url text
    check (claude_project_url is null or claude_project_url ~ '^https://claude\.ai/');

alter table public.tasks
  add column if not exists delegated_at timestamptz;
