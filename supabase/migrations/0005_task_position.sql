-- Manual task order inside a project (drag & drop, "Order by priority").

alter table public.tasks
  add column if not exists position double precision not null default 0;

-- Start from the current priority order within each project (Inbox = null project).
with ranked as (
  select id, row_number() over (
    partition by user_id, project_id
    order by priority, due_date nulls last, created_at desc
  ) as rn
  from public.tasks
)
update public.tasks t set position = r.rn from ranked r where r.id = t.id;

create index if not exists tasks_project_position_idx on public.tasks (project_id, position);
