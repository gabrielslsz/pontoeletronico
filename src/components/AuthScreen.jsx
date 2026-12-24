import { useState } from 'react';
import { supabase, authErrorMessage, isSupabaseConfigured } from '../lib/supabase.js';

export default function AuthScreen({ theme, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!isSupabaseConfigured) {
      setError('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
      } else {
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password });
        if (err) throw err;
        if (!data.session) {
          setInfo('Conta criada! Se o projeto exigir confirmação de e-mail, confirme o link enviado e entre novamente.');
          setMode('login');
        }
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      <button
        type="button" onClick={onToggleTheme}
        className="fixed top-4 right-4 w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-lg hover:bg-surface2"
        title="Alternar tema" aria-label="Alternar tema"
      >
        {theme === 'dark' ? '☀' : '☾'}
      </button>

      <div className="w-full max-w-md rounded-2xl bg-surface border border-line shadow-2xl p-7 anim-in">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent grid place-items-center text-2xl">◷</div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Ponto Eletrônico</h1>
            <p className="text-xs text-muted">Disciplina · Energia · Limites</p>
          </div>
        </div>

        <div className="flex gap-1 p-1 rounded-xl bg-surface2 border border-line mb-5">
          {[['login', 'Entrar'], ['signup', 'Criar conta']].map(([key, label]) => (
            <button
              key={key} type="button" onClick={() => { setMode(key); setError(''); setInfo(''); }}
              className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${mode === key ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="field-label" htmlFor="auth-email">E-mail</label>
            <input id="auth-email" className="field-input" type="email" required autoComplete="email"
              value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" />
          </div>
          <div>
            <label className="field-label" htmlFor="auth-password">Senha</label>
            <input id="auth-password" className="field-input" type="password" required minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" />
          </div>

          {error && <p className="text-sm text-danger font-semibold rounded-lg bg-[color-mix(in_srgb,var(--red)_12%,transparent)] px-3 py-2">{error}</p>}
          {info && <p className="text-sm text-ok font-semibold rounded-lg bg-[color-mix(in_srgb,var(--green)_12%,transparent)] px-3 py-2">{info}</p>}

          <button className="btn btn-primary w-full py-3" type="submit" disabled={busy}>
            {busy ? 'Aguarde...' : mode === 'login' ? 'Entrar no painel' : 'Criar conta e entrar'}
          </button>
        </form>

        <p className="text-xs text-muted mt-5 text-center">
          Seus dados ficam isolados por usuário com Row Level Security no Supabase.
        </p>
      </div>
    </div>
  );
}
