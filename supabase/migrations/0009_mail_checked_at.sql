-- When the company's mailbox was last checked by the mail → tasks scheduled task (shown on the ✉ button).

alter table public.companies
  add column if not exists mail_checked_at timestamptz;
