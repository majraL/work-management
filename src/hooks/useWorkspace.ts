import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { addDays } from '../lib/dates'
import type { Company, NewTask, NewTimeEntry, Project, Task, TimeEntry } from '../lib/types'

const DONE_HISTORY_LIMIT = 200
const TIME_HISTORY_DAYS = 120

/**
 * Loads projects + tasks for the signed-in user and keeps them in sync
 * across devices through Supabase Realtime. Mutations update the UI
 * immediately (optimistic) and roll back by reloading on error.
 */
export function useWorkspace(userId: string) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [entries, setEntries] = useState<TimeEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reloadTimer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    const [c, p, open, done, te] = await Promise.all([
      supabase.from('companies').select('*').order('position').order('created_at'),
      supabase.from('projects').select('*').order('position').order('created_at'),
      supabase.from('tasks').select('*').eq('done', false),
      supabase.from('tasks').select('*').eq('done', true)
        .order('completed_at', { ascending: false }).limit(DONE_HISTORY_LIMIT),
      supabase.from('time_entries').select('*').gte('work_date', addDays(-TIME_HISTORY_DAYS))
        .order('work_date', { ascending: false }).order('created_at', { ascending: false }),
    ])
    const err = c.error ?? p.error ?? open.error ?? done.error ?? te.error
    if (err) { setError(err.message); setLoading(false); return }
    setCompanies(c.data as Company[])
    setEntries((te.data as TimeEntry[]).map((e) => ({ ...e, hours: Number(e.hours) })))
    setProjects(p.data as Project[])
    setTasks([...(open.data as Task[]), ...(done.data as Task[])])
    setError(null)
    setLoading(false)
  }, [])

  // Coalesce bursts of realtime events into one reload.
  const scheduleReload = useCallback(() => {
    window.clearTimeout(reloadTimer.current)
    reloadTimer.current = window.setTimeout(load, 250)
  }, [load])

  useEffect(() => {
    load()
    const channel = supabase
      .channel(`workspace-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${userId}` }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter: `user_id=eq.${userId}` }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'companies', filter: `user_id=eq.${userId}` }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'time_entries', filter: `user_id=eq.${userId}` }, scheduleReload)
      .subscribe()

    // Phones suspend background tabs; refresh when the app comes back.
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(reloadTimer.current)
      supabase.removeChannel(channel)
    }
  }, [userId, load, scheduleReload])

  const fail = useCallback((message: string) => { setError(message); load() }, [load])

  // ---- tasks --------------------------------------------------------------
  const addTask = useCallback(async (input: NewTask) => {
    // New tasks go to the bottom of their project's list.
    const siblings = tasks.filter((t) => t.project_id === input.project_id && !t.done)
    const position = siblings.length ? Math.max(...siblings.map((t) => t.position)) + 1 : 1
    const row = { ...input, position }
    const temp: Task = {
      id: `temp-${crypto.randomUUID()}`, notes: '', done: false, completed_at: null, delegated_at: null, source: null,
      created_at: new Date().toISOString(), ...row,
    }
    setTasks((ts) => [...ts, temp])
    const { data, error } = await supabase.from('tasks').insert(row).select().single()
    if (error) return fail(error.message)
    setTasks((ts) => ts.map((t) => (t.id === temp.id ? (data as Task) : t)))
  }, [tasks, fail])

  /** Save a new order: ids top to bottom. Only rows whose position changes are written. */
  const reorderTasks = useCallback(async (ids: string[]) => {
    const next = new Map(ids.map((id, i) => [id, i + 1]))
    const changed = tasks.filter((t) => next.has(t.id) && t.position !== next.get(t.id) && !t.id.startsWith('temp-'))
    if (!changed.length) return
    setTasks((ts) => ts.map((t) => (next.has(t.id) ? { ...t, position: next.get(t.id)! } : t)))
    const results = await Promise.all(changed.map((t) =>
      supabase.from('tasks').update({ position: next.get(t.id) }).eq('id', t.id)))
    const err = results.find((r) => r.error)?.error
    if (err) fail(err.message)
  }, [tasks, fail])

  const updateTask = useCallback(async (id: string, patch: Partial<Task>) => {
    setTasks((ts) => ts.map((t) => (t.id === id
      ? { ...t, ...patch, ...('done' in patch ? { completed_at: patch.done ? new Date().toISOString() : null } : {}) }
      : t)))
    const { error } = await supabase.from('tasks').update(patch).eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  const deleteTask = useCallback(async (id: string) => {
    setTasks((ts) => ts.filter((t) => t.id !== id))
    const { error } = await supabase.from('tasks').delete().eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  // ---- projects -----------------------------------------------------------
  const addProject = useCallback(async (name: string, color: string, companyId: string | null) => {
    const siblings = projects.filter((p) => p.company_id === companyId)
    const position = siblings.length ? Math.max(...siblings.map((p) => p.position)) + 1 : 0
    const { data, error } = await supabase.from('projects')
      .insert({ name, color, position, company_id: companyId }).select().single()
    if (error) { fail(error.message); return null }
    setProjects((ps) => [...ps, data as Project])
    return data as Project
  }, [projects, fail])

  const updateProject = useCallback(async (id: string, patch: Partial<Project>) => {
    setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)))
    const { error } = await supabase.from('projects').update(patch).eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  const deleteProject = useCallback(async (id: string) => {
    setProjects((ps) => ps.filter((p) => p.id !== id))
    setTasks((ts) => ts.filter((t) => t.project_id !== id))
    const { error } = await supabase.from('projects').delete().eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  // ---- companies ----------------------------------------------------------
  const addCompany = useCallback(async (name: string, color: string) => {
    const position = companies.length ? Math.max(...companies.map((c) => c.position)) + 1 : 0
    const { data, error } = await supabase.from('companies').insert({ name, color, position }).select().single()
    if (error) { fail(error.message); return null }
    setCompanies((cs) => [...cs, data as Company])
    return data as Company
  }, [companies, fail])

  const updateCompany = useCallback(async (id: string, patch: Partial<Company>) => {
    setCompanies((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)))
    const { error } = await supabase.from('companies').update(patch).eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  /** Deleting a company deletes its projects and their tasks (DB cascade). */
  const deleteCompany = useCallback(async (id: string) => {
    const projectIds = new Set(projects.filter((p) => p.company_id === id).map((p) => p.id))
    setCompanies((cs) => cs.filter((c) => c.id !== id))
    setProjects((ps) => ps.filter((p) => p.company_id !== id))
    setTasks((ts) => ts.filter((t) => !t.project_id || !projectIds.has(t.project_id)))
    const { error } = await supabase.from('companies').delete().eq('id', id)
    if (error) fail(error.message)
  }, [projects, fail])

  // ---- time entries -------------------------------------------------------
  const addEntry = useCallback(async (input: NewTimeEntry) => {
    const { data, error } = await supabase.from('time_entries').insert(input).select().single()
    if (error) { fail(error.message); return }
    setEntries((es) => [{ ...(data as TimeEntry), hours: Number(data.hours) }, ...es])
  }, [fail])

  const updateEntry = useCallback(async (id: string, patch: Partial<TimeEntry>) => {
    setEntries((es) => es.map((e) => (e.id === id ? { ...e, ...patch } : e)))
    const { error } = await supabase.from('time_entries').update(patch).eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  const deleteEntry = useCallback(async (id: string) => {
    setEntries((es) => es.filter((e) => e.id !== id))
    const { error } = await supabase.from('time_entries').delete().eq('id', id)
    if (error) fail(error.message)
  }, [fail])

  return {
    entries, addEntry, updateEntry, deleteEntry, reorderTasks,
    companies, addCompany, updateCompany, deleteCompany,
    projects, tasks, loading, error, clearError: () => setError(null),
    addTask, updateTask, deleteTask, addProject, updateProject, deleteProject,
  }
}

export type Workspace = ReturnType<typeof useWorkspace>
