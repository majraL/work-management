# Work Management — notes for Claude

Personal project/to-do app. React 19 + TS + Vite, Tailwind v4 (`@tailwindcss/vite`, theme tokens in `src/index.css`), Supabase backend (project ref `mrkfketgmtauwsydqqes`).

Data model: companies → projects (`company_id`, nullable) → tasks (`project_id`, null = Inbox; manual order in `tasks.position`, see `reorderTasks`).

- Schema changes: add a new numbered file in `supabase/migrations/`, never edit an applied one. Keep RLS (`user_id = auth.uid()`) on every table, and `grant select, insert, update, delete … to authenticated` (this project doesn't auto-grant).
- Data access goes through `src/hooks/useWorkspace.ts` (optimistic update → Supabase → reload on error; realtime triggers a debounced reload).
- Priority: 1 high, 2 medium, 3 low, 4 none. Dates are local `YYYY-MM-DD` strings (`src/lib/dates.ts`), never UTC.
- Must work at phone width (390px) and respect safe-area insets; inputs are 16px on mobile to avoid iOS zoom.
- Check before committing: `npx tsc -b && npm run build`.
