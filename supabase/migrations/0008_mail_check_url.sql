-- Mail check: a company can link the Claude scheduled task that turns its email into tasks,
-- shown as a mail button next to the company title.

alter table public.companies
  add column if not exists mail_check_url text
    check (mail_check_url is null or mail_check_url ~ '^https://claude\.ai/');
