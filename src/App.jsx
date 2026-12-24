import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, authErrorMessage } from './lib/supabase.js';
import { loadSettings, saveSettings } from './lib/settings.js';
import { playSoftAlert, unlockAudio } from './lib/audio.js';
import { useAppData } from './hooks/useAppData.js';
import {
  classifyEntrance, computeFinalStatus, findExpectedSchedule, getActiveLog,
  getActivePause, getLogPlan, getVisualLevel
} from './lib/rules.js';
import { MINUTE, clockOf, formatDuration, minutesOnDate, todayKey } from './lib/time.js';
import AuthScreen from './components/AuthScreen.jsx';
import Header from './components/Header.jsx';
import PontoTab from './components/PontoTab.jsx';
import EscalaTab from './components/EscalaTab.jsx';
import EspelhoTab from './components/EspelhoTab.jsx';
import BancoTab from './components/BancoTab.jsx';
import { ConfirmModal, Modal } from './components/ui.jsx';

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tab, setTab] = useState('ponto');
  const [now, setNow] = useState(Date.now());
  const [settings, setSettings] = useState(() => loadSettings(null));
  const [dialog, setDialog] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [shutdownNote, setShutdownNote] = useState('');
  const [pauseReason, setPauseReason] = useState('');

  const lastAlert = useRef('none');
  const overtimePrompted = useRef(null);
  const user = session?.user || null;
  const api = useAppData(user);
  const { state, loading, offline } = api;
  const active = getActiveLog(state);

  /* -------------------- Auth & tema -------------------- */
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      setAuthLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next || null));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setSettings(loadSettings(user?.id));
  }, [user?.id]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => saveSettings(user?.id, { ...prev, ...patch }));
  }, [user?.id]);

  /* -------------------- Relógio e alertas globais -------------------- */
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const visualLevel = getVisualLevel(state, active, now, settings.tolerancia_min);
  useEffect(() => {
    document.body.classList.toggle('state-warning', visualLevel === 'warning');
    document.body.classList.toggle('state-danger', visualLevel === 'danger');
    if (visualLevel === 'danger' && lastAlert.current !== 'danger') playSoftAlert();
    lastAlert.current = visualLevel;
    return () => { document.body.classList.remove('state-warning', 'state-danger'); };
  }, [visualLevel]);

  useEffect(() => {
    if (!active || active.hora_extra_autorizada || dialog) return;
    const plan = getLogPlan(state, active);
    if (!plan) return;
    const end = minutesOnDate(active.data, plan.previsto_fim);
    if (now >= end && overtimePrompted.current !== active.id) {
      overtimePrompted.current = active.id;
      setDialog({ type: 'overtime', plan });
    }
  }, [now, active, state, dialog]);

  /* -------------------- Utilitários -------------------- */
  const toast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);

  const askConfirm = useCallback((title, text, okLabel, onConfirm) => {
    setDialog({ type: 'confirm', title, text, okLabel, onConfirm });
  }, []);

  const runMutation = useCallback(async (fn, successMsg) => {
    setBusy(true);
    try {
      const result = await fn();
      if (successMsg) toast(successMsg, 'success');
      return result;
    } catch (err) {
      toast(authErrorMessage(err), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  }, [toast]);

  /* -------------------- Ações de ponto -------------------- */
  const startClock = useCallback(async () => {
    unlockAudio();
    if (getActiveLog(state)) { toast('Já existe um ponto aberto. Encerre-o antes de iniciar outro.', 'warn'); return; }
    const nowTs = Date.now();
    const key = todayKey();
    const match = findExpectedSchedule(state, key, nowTs, settings.tolerancia_min);
    const plan = match.kind === 'current' ? match.schedule : null;
    const log = {
      data: key,
      schedule_id: plan?.id || null,
      area: plan ? plan.area : 'Avulso',
      entrada_real: nowTs,
      saida_real: null,
      pausas: [],
      status: 'em_andamento',
      hora_extra_autorizada: false,
      nota_parada: '',
      previsto_inicio: plan?.hora_inicio || null,
      previsto_fim: plan?.hora_fim || null,
      tolerancia_min: plan ? (plan.tolerancia_min ?? settings.tolerancia_min) : settings.tolerancia_min,
      tipo_limite: plan?.tipo_limite || 'rigido',
    };
    const created = await runMutation(() => api.createLog(log), 'Entrada registrada. Foco no bloco!');
    if (created) {
      overtimePrompted.current = null;
      lastAlert.current = 'active';
      const entry = plan ? classifyEntrance(nowTs, { ...plan, previsto_inicio: plan.hora_inicio }, settings.tolerancia_min) : null;
      if (entry?.late) toast(`Entrada registrada com ${entry.diffMin} min de atraso.`, 'warn');
    }
  }, [state, settings.tolerancia_min, api, runMutation, toast]);

  const finalizeLog = useCallback(async (note) => {
    const current = getActiveLog(state);
    if (!current || !note.trim()) return;
    const nowTs = Date.now();
    const pausas = current.pausas.map((p) => (p.fim == null ? { ...p, fim: nowTs } : p));
    const status = computeFinalStatus(
      { ...current, saida_real: nowTs },
      getLogPlan(state, current),
      settings.tolerancia_min
    );
    const updated = await runMutation(() => api.updateLog(current.id, {
      saida_real: new Date(nowTs).toISOString(),
      pausas,
      status,
      nota_parada: note.trim().slice(0, 160),
    }), 'Saída registrada.');
    if (updated) {
      overtimePrompted.current = null;
      lastAlert.current = 'none';
      setDialog(null);
      setShutdownNote('');
      toast(`Bloco encerrado · ${formatDuration(Math.max(0, (nowTs - current.entrada_real) - pausas.reduce((s, p) => s + (p.fim - p.inicio), 0)))} líquidos.`, 'success');
    }
  }, [state, settings.tolerancia_min, api, runMutation, toast]);

  const handlePrimary = useCallback(() => {
    unlockAudio();
    if (active) { setShutdownNote(''); setDialog({ type: 'shutdown' }); }
    else startClock();
  }, [active, startClock]);

  const handlePause = useCallback(async () => {
    if (!active) { toast('Bata a entrada antes de registrar uma pausa.', 'warn'); return; }
    unlockAudio();
    const pause = getActivePause(active);
    if (pause) {
      await runMutation(() => api.updateLog(active.id, {
        pausas: active.pausas.map((p) => (p.fim == null ? { ...p, fim: Date.now() } : p)),
      }), `Pausa encerrada (${pause.motivo}).`);
    } else {
      setPauseReason('');
      setDialog({ type: 'pause' });
    }
  }, [active, api, runMutation, toast]);

  const confirmPause = useCallback(async () => {
    if (!pauseReason || !active || getActivePause(active)) return;
    const updated = await runMutation(() => api.updateLog(active.id, {
      pausas: [...active.pausas, { inicio: Date.now(), fim: null, motivo: pauseReason }],
    }), 'Pausa iniciada.');
    if (updated) setDialog(null);
  }, [pauseReason, active, api, runMutation]);

  const authorizeOvertime = useCallback(async () => {
    if (!active) return;
    const updated = await runMutation(() => api.updateLog(active.id, { hora_extra_autorizada: true }), 'Hora extra autorizada.');
    if (updated) setDialog(null);
  }, [active, api, runMutation]);

  const cancelShutdown = useCallback(() => {
    overtimePrompted.current = null;
    setDialog(null);
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
    setDialog(null);
    setTab('ponto');
  }

  /* -------------------- Render -------------------- */
  if (authLoading) {
    return <div className="min-h-screen grid place-items-center text-muted text-sm">Carregando...</div>;
  }
  if (!session) {
    return <AuthScreen theme={settings.theme} onToggleTheme={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })} />;
  }

  const overtimePlan = dialog?.type === 'overtime' ? dialog.plan : null;
  const overtimeFlexNote = overtimePlan?.tipo_limite === 'flexivel'
    ? ` Este bloco é flexível (tolerância de saída de ${overtimePlan.tolerancia_min ?? settings.tolerancia_min} min); a autorização cobre qualquer tempo além disso.`
    : '';

  return (
    <div className="min-h-screen">
      <Header now={now} tab={tab} setTab={setTab} theme={settings.theme}
        onToggleTheme={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
        user={user} onSignOut={handleSignOut} visualLevel={visualLevel} offline={offline} />

      <main className="max-w-[1120px] mx-auto px-3 sm:px-4 pt-5 pb-16">
        {offline && (
          <div className="mb-4 rounded-xl bg-[color-mix(in_srgb,var(--yellow)_14%,transparent)] border border-warn px-4 py-2.5 text-xs text-warn font-semibold">
            Sem conexão com o Supabase — exibindo o último snapshot salvo neste navegador. Alterações exigem conexão.
          </div>
        )}
        {loading && <div className="text-sm text-muted py-8 text-center">Sincronizando seus dados...</div>}

        <div className={tab === 'ponto' ? 'flex flex-col gap-4' : 'hidden'}>
          <PontoTab state={state} settings={settings} now={now} active={active} visualLevel={visualLevel}
            onPrimary={handlePrimary} onPause={handlePause} />
        </div>
        <div className={tab === 'escala' ? 'flex flex-col gap-4' : 'hidden'}>
          <EscalaTab state={state} settings={settings} onSettings={updateSettings} onToast={toast}
            askConfirm={askConfirm} api={api} />
        </div>
        <div className={tab === 'espelho' ? 'flex flex-col gap-4' : 'hidden'}>
          <EspelhoTab state={state} settings={settings} onSettings={updateSettings} onToast={toast}
            askConfirm={askConfirm} api={api} />
        </div>
        <div className={tab === 'banco' ? 'flex flex-col gap-4' : 'hidden'}>
          <BancoTab state={state} settings={settings} now={now} />
        </div>
      </main>

      {/* Trava de Hora Extra (obrigatória) */}
      <Modal open={dialog?.type === 'overtime'} onClose={null} icon="⛔" title="Teto do bloco atingido"
        footer={<>
          <button type="button" className="btn btn-primary" onClick={() => { setShutdownNote(''); setDialog({ type: 'shutdown' }); }}>
            Encerrar Agora
          </button>
          <button type="button" className="btn btn-danger" onClick={authorizeOvertime} disabled={busy}>
            Autorizar Hora Extra
          </button>
        </>}>
        <p className="text-sm text-ink">
          Você atingiu o teto deste bloco{overtimePlan ? ` (${clockOf(minutesOnDate(active?.data || todayKey(), overtimePlan.previsto_fim))})` : ''}.
          Deseja realmente iniciar hora extra?{overtimeFlexNote}
        </p>
      </Modal>

      {/* Shutdown Ritual */}
      <Modal open={dialog?.type === 'shutdown'} onClose={cancelShutdown} icon="✍" title="Shutdown Ritual"
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={cancelShutdown}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!shutdownNote.trim() || busy} onClick={() => finalizeLog(shutdownNote)}>
            Confirmar Saída
          </button>
        </>}>
        <p className="mb-3">Antes de bater a saída, registre onde parou para retomar sem perder energia:</p>
        <label className="field-label" htmlFor="shutdown-note">Onde parei e qual o próximo passo?</label>
        <input id="shutdown-note" className="field-input" maxLength={160} autoFocus autoComplete="off"
          placeholder="Ex.: Terminei a função X; próximo: escrever testes"
          value={shutdownNote} onChange={(e) => setShutdownNote(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && shutdownNote.trim()) finalizeLog(shutdownNote); }} />
      </Modal>

      {/* Pausa Rápida */}
      <Modal open={dialog?.type === 'pause'} onClose={() => setDialog(null)} icon="⏸" title="Pausa Rápida"
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setDialog(null)}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!pauseReason || busy} onClick={confirmPause}>Iniciar Pausa</button>
        </>}>
        <p className="mb-3">Selecione o motivo da pausa. O tempo pausado não conta no realizado.</p>
        <label className="field-label" htmlFor="pause-reason">Motivo</label>
        <select id="pause-reason" className="field-input" value={pauseReason} onChange={(e) => setPauseReason(e.target.value)}>
          <option value="">Selecione...</option>
          {['Água/Banheiro', 'Descanso de tela', 'Imprevisto', 'Outro'].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </Modal>

      {/* Confirmação genérica */}
      <ConfirmModal
        open={dialog?.type === 'confirm'} title={dialog?.title} text={dialog?.text} okLabel={dialog?.okLabel}
        onCancel={() => setDialog(null)}
        onConfirm={async () => { const fn = dialog?.onConfirm; setDialog(null); if (fn) await fn(); }}
      />

      {/* Toasts */}
      <div className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 max-w-[min(360px,calc(100vw-32px))]">
        {toasts.map((t) => (
          <div key={t.id} className={`anim-in rounded-xl bg-surface2 border px-3.5 py-2.5 text-xs font-semibold shadow-xl ${
            t.type === 'success' ? 'border-ok' : t.type === 'error' ? 'border-danger' : t.type === 'warn' ? 'border-warn' : 'border-line-strong'
          }`}>{t.message}</div>
        ))}
      </div>
    </div>
  );
}
