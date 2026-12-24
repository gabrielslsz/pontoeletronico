import { Badge } from './ui.jsx';
import { longDateBR, todayKey } from '../lib/time.js';

const TABS = [
  { id: 'ponto', icon: '⏱', label: 'Bater Ponto' },
  { id: 'escala', icon: '▦', label: 'Minha Escala' },
  { id: 'espelho', icon: '☰', label: 'Espelho' },
  { id: 'banco', icon: '◫', label: 'Banco de Horas' },
];

export default function Header({ now, tab, setTab, theme, onToggleTheme, user, onSignOut, visualLevel, offline }) {
  const clock = new Date(now).toLocaleTimeString('pt-BR', { hour12: false });
  return (
    <header className="app-header sticky top-0 z-20 border-b border-line bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-md">
      <div className="max-w-[1120px] mx-auto px-3 sm:px-4">
        <div className="flex items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent grid place-items-center text-2xl shrink-0">◷</span>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight truncate">Ponto Eletrônico</h1>
              <p className="text-xs text-muted hidden sm:block">{longDateBR(todayKey())}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {offline && <Badge tone="yellow" title="Exibindo último snapshot salvo localmente">Offline</Badge>}
            {visualLevel === 'warning' && <Badge tone="yellow">⚠ No limite</Badge>}
            {visualLevel === 'danger' && <Badge tone="red">⛔ Hora extra</Badge>}
            <span className="tabular text-sm font-semibold text-muted px-2.5 py-1.5 rounded-lg border border-line hidden sm:inline">
              {clock.slice(0, 5)}
            </span>
            <button type="button" onClick={onToggleTheme} className="w-9 h-9 rounded-xl bg-surface border border-line grid place-items-center hover:bg-surface2"
              title="Alternar tema" aria-label="Alternar tema">
              {theme === 'dark' ? '☀' : '☾'}
            </button>
            <button type="button" onClick={onSignOut} className="px-3 h-9 rounded-xl bg-surface border border-line text-xs font-semibold text-muted hover:text-ink hover:bg-surface2"
              title={`Sair (${user?.email || ''})`}>
              Sair
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto" aria-label="Navegação principal">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-3 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition ${tab === t.id ? 'text-accent border-accent' : 'text-muted border-transparent hover:text-ink'}`}>
              <span>{t.icon}</span><span>{t.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}
