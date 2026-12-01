-- Tasks created from incoming email: remember where they came from so a mail is never added twice.

alter table public.tasks
  add column if not exists source text,          -- e.g. 'email'
  add column if not exists source_ref text;      -- e.g. sender + subject + received time

create unique index if not exists tasks_user_source_ref_uniq
  on public.tasks (user_id, source_ref) where source_ref is not null;
