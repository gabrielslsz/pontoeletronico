import { useState } from 'react';
import { formatDateBR, formatDuration, signedDuration } from '../lib/time.js';
import { computeBanco } from '../lib/rules.js';
import { EmptyState } from './ui.jsx';

const PERIODS = [['semana', 'Semana'], ['mes', 'Mês'], ['tudo', 'Tudo']];

export default function BancoTab({ state, settings, now }) {
  const [period, setPeriod] = useState('semana');
  const b = computeBanco(state, period, now, settings.tolerancia_min);
  const maxMs = Math.max(60 * 60000, ...b.areas.map((r) => Math.max(r.plannedMs, r.realizedMs)));
  const balanceClass = b.balanceMs > 0 ? 'text-ok' : b.balanceMs < 0 ? 'text-danger' : 'text-muted';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[11px] font-bold uppercase tracking-widest text-muted">Período</span>
        <div className="inline-flex gap-0.5 p-1 rounded-xl bg-surface border border-line">
          {PERIODS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setPeriod(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${period === id ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">{formatDateBR(b.range.start)} a {formatDateBR(b.range.end)}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-surface border border-accent p-5 shadow-lg flex flex-col gap-2.5">
          <span className="text-[11px] font-bold uppercase tracking-widest text-muted">Aderência à Escala</span>
          <div className="text-4xl font-extrabold tracking-tight tabular">{b.adherence == null ? '—' : `${b.adherence}%`}</div>
          <div className="w-full h-2 rounded-full bg-surface3 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-accent to-ok transition-all duration-300" style={{ width: `${b.adherence ?? 0}%` }} />
          </div>
          <p className="text-xs text-muted">
            {b.logs.length
              ? `${b.adherentCount} de ${b.logs.length} bloco(s) iniciados e encerrados na janela · ${b.onTimeEntries} entradas OK · ${b.onTimeExits} saídas no limite · ${b.overtimeCount} extrapolaçã(o/es)`
              : 'Nenhum bloco encerrado neste período.'}
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-muted">Saldo de Horas</span>
          <div className={`text-4xl font-extrabold tracking-tight tabular ${balanceClass}`}>{signedDuration(b.balanceMs)}</div>
          <p className="text-xs text-muted">Realizado líquido − planejado</p>
          <div className="flex flex-wrap gap-3 text-xs text-muted mt-2">
            <span><strong>{b.logs.length}</strong> blocos</span>
            <span><strong>{b.plannedLabel}</strong> planejados</span>
            <span><strong>{b.realizedLabel}</strong> realizados</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <h2 className="font-bold text-base mb-0.5">Saldo por Área</h2>
        <p className="text-xs text-muted mb-4">Planejado vs. realizado no período selecionado.</p>
        <div className="table-wrap">
          <table className="data-table" style={{ minWidth: 560 }}>
            <thead>
              <tr><th>Área</th><th>Planejado</th><th>Realizado</th><th>Saldo</th><th>Blocos</th></tr>
            </thead>
            <tbody>
              {b.areas.length ? b.areas.map((r) => {
                const balance = r.realizedMs - r.plannedMs;
                const cls = balance > 0 ? 'text-ok' : balance < 0 ? 'text-danger' : 'text-muted';
                return (
                  <tr key={r.area}>
                    <td><strong>{r.area}</strong></td>
                    <td className="tabular">{formatDuration(r.plannedMs)}</td>
                    <td className="tabular">{formatDuration(r.realizedMs)}</td>
                    <td className={`tabular font-bold ${cls}`}>{signedDuration(balance)}</td>
                    <td className="tabular">{r.count}</td>
                  </tr>
                );
              }) : <tr><td colSpan={5}><EmptyState className="border-0">Sem dados neste período.</EmptyState></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="font-bold text-base">Planejado × Realizado por Área</h2>
            <p className="text-xs text-muted mt-0.5">Horas planejadas até hoje no período, comparadas ao tempo líquido registrado.</p>
          </div>
          <div className="flex gap-3.5 text-xs text-muted">
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-accent mr-1.5" />Planejado</span>
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-ok mr-1.5" />Realizado</span>
          </div>
        </div>
        {b.areas.length ? (
          <div className="flex flex-col gap-4">
            {b.areas.map((r) => (
              <div key={r.area} className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] gap-2 sm:gap-3 items-center">
                <div className="text-sm font-semibold truncate" title={r.area}>{r.area}</div>
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_56px] gap-2 items-center">
                    <div className="h-3 rounded-md bg-surface2 overflow-hidden"><div className="h-full rounded-md bg-accent" style={{ width: `${(r.plannedMs / maxMs) * 100}%` }} /></div>
                    <span className="text-xs text-muted tabular text-right">{formatDuration(r.plannedMs)}</span>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_56px] gap-2 items-center">
                    <div className="h-3 rounded-md bg-surface2 overflow-hidden"><div className={`h-full rounded-md ${r.realizedMs > r.plannedMs ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${(r.realizedMs / maxMs) * 100}%` }} /></div>
                    <span className="text-xs text-muted tabular text-right">{formatDuration(r.realizedMs)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState>Sem dados para o gráfico.</EmptyState>}
      </div>
    </div>
  );
}
