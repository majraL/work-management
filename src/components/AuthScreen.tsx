import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const { data, error } = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (error) return setMessage({ text: error.message, error: true })
    if (mode === 'signup' && !data.session) {
      setMessage({ text: 'Check your email to confirm the account, then sign in.', error: false })
      setMode('signin')
    }
  }

  return (
    <div className="min-h-dvh grid place-items-center px-4 bg-canvas">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <div className="text-center space-y-1">
          <div className="mx-auto size-12 rounded-2xl bg-accent grid place-items-center text-white text-xl font-semibold">W</div>
          <h1 className="text-xl font-semibold text-ink">Work Management</h1>
          <p className="text-sm text-muted">{mode === 'signin' ? 'Sign in to your projects' : 'Create your account'}</p>
        </div>

        <label className="block">
          <span className="text-sm text-muted">Email</span>
          <input type="email" required autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)} className="field mt-1" />
        </label>
        <label className="block">
          <span className="text-sm text-muted">Password</span>
          <input type="password" required minLength={8}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1" />
        </label>

        {message && (
          <p className={`text-sm ${message.error ? 'text-red-500' : 'text-emerald-600'}`}>{message.text}</p>
        )}

        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? '…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>

        <button type="button" className="w-full text-sm text-muted hover:text-ink"
          onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setMessage(null) }}>
          {mode === 'signin' ? 'No account yet? Create one' : 'Already have an account? Sign in'}
        </button>
      </form>
    </div>
  )
}

export function SetupScreen() {
  return (
    <div className="min-h-dvh grid place-items-center px-4 bg-canvas">
      <div className="max-w-md space-y-3 text-ink">
        <h1 className="text-xl font-semibold">Almost there</h1>
        <p className="text-muted text-sm">
          Supabase isn't configured. Copy <code>.env.example</code> to <code>.env.local</code>,
          fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, and restart <code>npm run dev</code>.
          The README has the full steps.
        </p>
      </div>
    </div>
  )
}
