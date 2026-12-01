-- Newer Supabase projects don't auto-grant table access to API roles.
-- Signed-in users get CRUD (still filtered by RLS); anonymous users get nothing.
-- TRUNCATE bypasses RLS, so it is revoked from both API roles.

grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.tasks    to authenticated;

revoke truncate on public.projects from anon, authenticated;
revoke truncate on public.tasks    from anon, authenticated;
