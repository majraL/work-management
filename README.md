# Work Management

All my projects in one place. Each project has its own to-do list with priorities, plus a **Today** view to open every morning. Works on desktop (Mac Dock) and phone (home screen), and both stay in sync live.

**Live:** https://work-management-beta-seven.vercel.app (Vercel, auto-deploys from `main`)

**Stack:** React + TypeScript + Vite · Tailwind CSS v4 · Supabase (Postgres, Auth, Realtime) · hosted on Vercel.

## Features

- **Companies → Projects → Tasks:** companies (clients) group their projects; create, rename, recolor, archive, delete both
- **Company view:** all open tasks of a company, grouped by project
- **Task details:** title, notes, priority (High / Medium / Low / None), due date, Inbox for unsorted tasks
- **Tasks:** every open task from all companies in one list, grouped by priority
- **Today:** overdue + due today + high-priority tasks without a date, sorted by priority
- **Upcoming:** everything scheduled after today, grouped by date
- **Quick add shorthand:** `Call client !1 #plinara tomorrow`
  - `!1` `!2` `!3` sets the priority (high / medium / low)
  - `#agropool` → project by name, `#netiva/agropool` → company/project, `#netiva` → that company's first project
  - `today` / `tomorrow` (`danas` / `sutra`) or `@2026-12-24` sets the due date
- **Time tracking** (per company, on for Netiva): finishing a task asks for *day · hours · description*; **Timesheet** lists it per day with copy buttons (`01.12.2026 - 1.5h - …`) for pasting into an hours app
- **Invoices** (Epepe: fixed price + HUB3 payment barcode, Netiva: asks for hours + SEPA QR code): **+ Invoice** reads the numbered PDFs in `YR/1. RAČUNI`, takes the next number, saves the PDF there and moves every `*_TEMPLATE.docx` to that number. Runs in the browser (Chrome on the Mac); prices, addresses and bank details come from the templates and are never uploaded
- **Live sync** between devices (Supabase Realtime), refreshed when the app comes back to the foreground
- Installable as an app (PWA manifest + icons), light/dark mode

## Setup (once)

### 1. Supabase
1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run every file in [`supabase/migrations/`](supabase/migrations/) in order.
3. **Project Settings → API** → copy the *Project URL* and *anon public* key.
4. (Optional) **Authentication → Providers → Email** → turn off "Confirm email" if you want to sign in right away without the confirmation mail.

### 2. Run locally
```bash
cp .env.example .env.local   # paste the URL and anon key
npm install
npm run dev                  # http://localhost:5173
```
`npm run dev` also prints a Network URL. Open it on your phone (same Wi-Fi) to test.

### 3. Deploy (Vercel)
1. [vercel.com](https://vercel.com) → **Add New Project** → import `majraL/work-management`.
2. Add the env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Deploy. Every push to `main` redeploys automatically.

### 4. Install as an app
- **iPhone:** open the Vercel URL in Safari → Share → *Add to Home Screen*
- **Android:** Chrome → ⋮ → *Install app*
- **Mac:** Safari → File → *Add to Dock* (or Chrome → Install)

## Security
The anon key is public by design. All data is protected by Row Level Security: every row is tied to `auth.uid()`, so each account only sees its own projects and tasks.

## Structure
```
supabase/migrations/   database schema + RLS + realtime
src/
  lib/                 supabase client, types, dates, sorting, quick-add parser
  hooks/               useAuth, useWorkspace (data + realtime + optimistic updates)
  components/          Sidebar, Board (views), TaskItem, TaskSection, QuickAdd, ProjectSettings, AuthScreen
```

## Ideas for next
- Drag & drop ordering
- Recurring tasks
- Offline support (service worker + local queue)
- Morning summary notification
