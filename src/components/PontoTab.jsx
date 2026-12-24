import {
  DAY_NAMES, WARNING_MIN, clockOf, formatDateBR, formatDuration, longDateBR,
  minutesOnDate, parseDateKey, todayKey
} from '../lib/time.js';
import {
  findExpectedSchedule, getActivePause, getEffectiveSchedules, getLogPlan,
  netMs, pauseDurationMs, toleranceOf
} from '../lib/rules.js';
import { Badge, EmptyState, StatusBadge } from './ui.jsx';

function stateOfButton(active, state, now, settings) {
  if (!active) {
    return { label: 'Bater Entrada', icon: '▶', state: 'Aguardando', tone: 'neutral', cls: 'bg-accent text-white shadow-[0_10px_26px_color-mix(in_srgb,var(--accent)_28%,transparent)]' };
  }
  const plan = getLogPlan(state, active);
  const end = plan ? minutesOnDate(active.data, plan.previsto_fim) : Infinity;
  if (now >= end) return { label: 'Bater Saída', icon: '■', state: 'Hora extra', tone: 'red', cls: 'bg-danger text-white shadow-[0_10px_26px_color-mix(in_srgb,var(--red)_24%,transparent)]' };
  if (now >= end - WARNING_MIN * 60000) return { label: 'Bater Saída', icon: '■', state: 'No limite', tone: 'yellow', cls: 'bg-warn text-[#241900] shadow-[0_10px_26px_color-mix(in_srgb,var(--yellow)_24%,transparent)]' };
  return { label: 'Bater Saída', icon: '■', state: 'Em andamento', tone: 'green', cls: 'bg-ok text-[#061a12] shadow-[0_10px_26px_color-mix(in_srgb,var(--green)_22%,transparent)]' };
}

export default function PontoTab({ state, settings, now, active, visualLevel, onPrimary, onPause }) {
  const key = todayKey();
  const plans = getEffectiveSchedules(state, key);
  const expected = active
    ? { schedule: getLogPlan(state, active), kind: 'active' }
    : findExpectedSchedule(state, key, now, settings.tolerancia_min);
  const btn = stateOfButton(active, state, now, settings);
  const pause = getActivePause(active);
  const todayLogs = state.time_logs.filter((l) => l.data === key && l.saida_real != null);
  const netToday = todayLogs.reduce((sum, l) => sum + netMs(l), 0);
  const atypicalActive = Boolean((state.atypical_days || []).find((r) => r.data === key));

  // Banner de estado
  let banner = null;
  if (active) {
    const plan = getLogPlan(state, active);
    if (plan) {
      const end = minutesOnDate(active.data, plan.previsto_fim);
      const remaining = Math.ceil((end - now) / 60000);
      if (now >= end) {
        banner = {
          danger: true, icon: '⛔',
          title: active.hora_extra_autorizada ? 'Hora extra em andamento' : 'Teto do bloco atingido',
          text: active.hora_extra_autorizada
            ? `Hora extra autorizada após ${plan.previsto_fim}. Encerre assim que concluir o necessário.`
            : `O teto de ${plan.previsto_fim} foi atingido. Encerre agora ou autorize hora extra.`,
        };
      } else if (remaining <= WARNING_MIN) {
        banner = {
          danger: false, icon: '⚠',
          title: `Faltam ${Math.max(1, remaining)} minuto(s) para o fim do bloco`,
          text: `Prepare o encerramento de "${plan.area}" até ${plan.previsto_fim} para preservar sua aderência.`,
        };
      }
    }
  }

  const plan = expected.schedule;
  const expectedStart = plan ? minutesOnDate(key, plan.previsto_inicio || plan.hora_inicio) : null;
  const expectedEnd = plan ? minutesOnDate(key, plan.previsto_fim || plan.hora_fim) : null;
  const tol = plan ? toleranceOf(plan, settings.tolerancia_min) : settings.tolerancia_min;

  let eyebrow = 'Escala de hoje';
  let expectedNote = 'Ajuste sua escala em "Minha Escala" ou registre um Dia Atípico.';
  if (plan) {
    if (expected.kind === 'active') {
      eyebrow = 'Bloco em andamento';
      expectedNote = `Entrada real: ${clockOf(active.entrada_real)}${active.entrada_real > expectedStart + tol * 60000 ? ' (após a janela)' : ''}. Teto: ${plan.previsto_fim || plan.hora_fim}.`;
    } else if (expected.kind === 'current') {
      eyebrow = 'Bloco atual esperado';
      expectedNote = `Teto em ${formatDuration(Math.max(0, expectedEnd - now))} — janela aberta para entrada.`;
    } else {
      eyebrow = 'Próximo bloco do dia';
      expectedNote = `Começa em ${formatDuration(Math.max(0, expectedStart - now))} (tolerância de ${tol} min).`;
    }
  } else if (active) {
    expectedNote = 'Você está com um ponto aberto de outro dia — encerre-o antes de continuar.';
  }

  // Linhas de hoje
  const rows = [];
  const used = new Set();
  const logs = state.time_logs.filter((l) => l.data === key);
  for (const s of plans) {
    const match = logs.find((l) => l.schedule_id === s.id && !used.has(l.id));
    if (match) used.add(match.id);
    let sub = '';
    if (match && match.saida_real == null) sub = `Entrada ${clockOf(match.entrada_real)} · ${formatDuration(netMs(match, now))} líquidos`;
    else if (match) sub = `${clockOf(match.entrada_real)} – ${clockOf(match.saida_real)} · ${formatDuration(netMs(match))} líquidos${match.nota_parada ? ` · ${match.nota_parada}` : ''}`;
    else sub = s.tipo_limite === 'flexivel' ? 'Limite flexível' : 'Limite rígido';
    rows.push({ key: s.id, time: `${s.hora_inicio}–${s.hora_fim}`, area: s.area, sub,
      badge: match ? <StatusBadge status={match.status} /> : <Badge>Aguardando</Badge>,
      current: active && match?.id === active.id });
  }
  for (const l of logs.filter((x) => !used.has(x.id))) {
    const lp = getLogPlan(state, l);
    rows.push({ key: l.id, time: lp ? `${lp.previsto_inicio}–${lp.previsto_fim}` : 'Avulso', area: l.area,
      sub: `${clockOf(l.entrada_real)} – ${l.saida_real ? clockOf(l.saida_real) : 'em andamento'}${l.nota_parada ? ` · ${l.nota_parada}` : ''}`,
      badge: <StatusBadge status={l.status} />, current: false });
  }

  return (
    <div className="flex flex-col gap-4">
      {banner && (
        <div className={`flex items-center gap-3.5 rounded-2xl px-4 py-3.5 border anim-in ${banner.danger ? 'bg-[color-mix(in_srgb,var(--red)_14%,transparent)] border-danger' : 'bg-[color-mix(in_srgb,var(--yellow)_15%,transparent)] border-warn'}`} role="status">
          <span className="text-2xl leading-none">{banner.icon}</span>
          <div>
            <strong className="block text-sm">{banner.title}</strong>
            <p className="text-xs text-muted mt-0.5">{banner.text}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg flex flex-col justify-between min-h-[190px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-widest text-muted">Agora</span>
              <div className="text-sm font-semibold capitalize mt-1">{longDateBR(key)}</div>
            </div>
            {atypicalActive && <Badge tone="purple">Dia Atípico</Badge>}
          </div>
          <div className="text-[clamp(2.6rem,7vw,3.8rem)] font-extrabold tracking-tight tabular leading-tight my-2">
            {new Date(now).toLocaleTimeString('pt-BR', { hour12: false })}
          </div>
          <div className="border-t border-line pt-2.5 text-xs text-muted">
            {todayLogs.length ? `${todayLogs.length} bloco(s) concluído(s) hoje · ${formatDuration(netToday)} líquidos` : 'Nenhum bloco registrado hoje'}
          </div>
        </div>

        <div className="state-card rounded-2xl bg-surface border border-line p-5 shadow-lg flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-muted">{eyebrow}</span>
            {expected.kind === 'active' && <StatusBadge status={active.status} />}
          </div>
          {plan ? <>
            <div className="text-xl font-bold tracking-tight">{plan.area}</div>
            <div className="text-lg font-bold tabular text-accent">
              {plan.previsto_inicio || plan.hora_inicio} — {plan.previsto_fim || plan.hora_fim}
              <span className="text-xs font-normal text-muted ml-2">({formatDuration(expectedEnd - expectedStart)})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="text-xs px-2.5 py-1 rounded-lg bg-surface2 border border-line text-muted">Tolerância: {tol} min</span>
              <span className="text-xs px-2.5 py-1 rounded-lg bg-surface2 border border-line text-muted">Limite {plan.tipo_limite === 'flexivel' ? 'Flexível' : 'Rígido'}</span>
              <span className="text-xs px-2.5 py-1 rounded-lg bg-surface2 border border-line text-muted">Entrada: {clockOf(expectedStart)} ±{tol} min</span>
            </div>
          </> : <div className="text-xl font-bold">Sem mais blocos hoje</div>}
          <p className="text-xs text-muted">{expectedNote}</p>
        </div>
      </div>

      <div className="state-card rounded-2xl bg-surface border border-line p-5 shadow-lg flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-widest text-muted">Registro de ponto</span>
          <Badge tone={btn.tone}>{btn.state}</Badge>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onPrimary}
            className={`btn flex-1 min-w-[240px] py-5 text-lg rounded-xl ${btn.cls}`}>
            <span className="text-xl">{btn.icon}</span>{btn.label}
          </button>
          <button type="button" onClick={onPause} disabled={!active}
            className={`btn min-w-[180px] py-4 text-base ${pause ? 'bg-warn text-[#241900]' : 'btn-secondary'}`}>
            <span>{pause ? '▶' : '⏸'}</span>{pause ? 'Retomar Pausa' : 'Pausa Rápida'}
          </button>
        </div>

        {active && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3.5 border-t border-line">
            <div className="rounded-xl bg-surface2 border border-line p-3">
              <span className="block text-xs text-muted">Decorrido</span>
              <strong className="tabular text-base">{formatDuration(Math.max(0, now - active.entrada_real))}</strong>
            </div>
            <div className="rounded-xl bg-surface2 border border-line p-3">
              <span className="block text-xs text-muted">Líquido (sem pausas)</span>
              <strong className="tabular text-base">{formatDuration(netMs(active, now))}</strong>
            </div>
            <div className="rounded-xl bg-surface2 border border-line p-3">
              <span className="block text-xs text-muted">Pausas ({active.pausas.length})</span>
              <strong className="tabular text-base">{formatDuration(pauseDurationMs(active, now))}</strong>
            </div>
            <div className="rounded-xl bg-surface2 border border-line p-3">
              <span className="block text-xs text-muted">{expectedEnd != null && expectedEnd < now ? 'Hora extra' : 'Para o teto'}</span>
              <strong className="tabular text-base" style={{ color: expectedEnd != null && expectedEnd < now ? 'var(--red)' : undefined }}>
                {expectedEnd != null ? formatDuration(Math.abs(expectedEnd - now)) : '—'}
              </strong>
            </div>
            {pause && (
              <div className="col-span-full rounded-xl bg-surface2 border border-line p-3 text-sm">
                <span className="text-xs text-muted block">Pausa em andamento</span>
                <strong>{pause.motivo} · {formatDuration(now - pause.inicio)}</strong>
              </div>
            )}
            {active.hora_extra_autorizada && (
              <div className="col-span-full text-sm font-semibold text-danger">Hora extra autorizada</div>
            )}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-base">Blocos de hoje</h2>
          <span className="text-xs text-muted">{formatDateBR(key)}</span>
        </div>
        {rows.length ? (
          <div className="flex flex-col gap-2">
            {rows.map((r) => (
              <div key={r.key} className={`grid grid-cols-[82px_minmax(0,1fr)_auto] sm:grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-2.5 border ${r.current ? 'border-accent bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]' : 'border-line bg-surface2'}`}>
                <span className="tabular text-xs font-bold text-muted">{r.time}</span>
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate">{r.area}</div>
                  <div className="text-xs text-muted truncate" title={r.sub}>{r.sub}</div>
                </div>
                <div>{r.badge}</div>
              </div>
            ))}
          </div>
        ) : <EmptyState>Sem blocos programados para hoje. Crie blocos em "Minha Escala".</EmptyState>}
      </div>
    </div>
  );
}
