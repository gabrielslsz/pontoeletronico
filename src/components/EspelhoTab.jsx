import { useMemo, useState } from 'react';
import {
  DAY_NAMES, MINUTE, clockOf, escapeHtml, formatDateBR, formatDuration,
  parseDateKey, todayKey
} from '../lib/time.js';
import { evaluateLog, netMs, pauseDurationMs } from '../lib/rules.js';
import { Badge, EmptyState, Modal, StatusBadge } from './ui.jsx';

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export default function EspelhoTab({ state, settings, onSettings, onToast, askConfirm, api }) {
  const [date, setDate] = useState('');
  const [area, setArea] = useState('');
  const [details, setDetails] = useState(null);

  const areas = useMemo(() => [...new Set([
    ...state.schedules.map((s) => s.area), ...state.time_logs.map((l) => l.area)
  ])].sort(), [state]);

  const logs = useMemo(() => state.time_logs
    .filter((l) => l.saida_real != null)
    .filter((l) => (!date || l.data === date) && (!area || l.area === area))
    .sort((a, b) => b.entrada_real - a.entrada_real), [state, date, area]);

  function exportCSV() {
    if (!logs.length) return onToast('Nenhum registro para exportar.', 'warn');
    const header = ['Data', 'Área', 'Previsto', 'Entrada Real', 'Saída Real', 'Pausas (min)', 'Realizado Líquido', 'Status', 'Hora Extra Autorizada', 'Nota de Parada'];
    const lines = [header.map(csvCell).join(';')];
    for (const l of logs) {
      const ev = evaluateLog(state, l, settings.tolerancia_min);
      lines.push([
        formatDateBR(l.data), l.area,
        ev ? `${ev.plan.previsto_inicio}-${ev.plan.previsto_fim}` : '',
        clockOf(l.entrada_real), clockOf(l.saida_real),
        Math.round(pauseDurationMs(l) / MINUTE),
        formatDuration(netMs(l)),
        ({ no_horario: 'No horário', atraso: 'Atraso', hora_extra: 'Hora extra', em_andamento: 'Em andamento' })[l.status] || l.status,
        l.hora_extra_autorizada ? 'Sim' : 'Não',
        l.nota_parada,
      ].map(csvCell).join(';'));
    }
    downloadFile('\uFEFF' + lines.join('\r\n'), `espelho-ponto-${todayKey()}.csv`, 'text/csv;charset=utf-8');
    onToast(`${logs.length} registro(s) exportado(s) em CSV.`, 'success');
  }

  function exportJSON() {
    const payload = {
      app: 'ponto-eletronico-pessoal', version: 2, exported_at: new Date().toISOString(),
      settings, data: state,
    };
    downloadFile(JSON.stringify(payload, null, 2), `backup-ponto-${todayKey()}.json`, 'application/json;charset=utf-8');
    onToast('Backup JSON gerado.', 'success');
  }

  function handleImport(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        if (!Array.isArray(candidate.schedules) || !Array.isArray(candidate.time_logs)) {
          throw new Error('Arquivo inválido: faltam "schedules" ou "time_logs".');
        }
        askConfirm('Restaurar backup?', 'Os dados atuais da sua conta serão substituídos pelo backup selecionado.', 'Restaurar', async () => {
          if (parsed.settings?.tolerancia_min != null) onSettings({ tolerancia_min: Number(parsed.settings.tolerancia_min) });
          await api.restoreBackup(candidate);
          setDetails(null);
          onToast('Backup restaurado com sucesso.', 'success');
        });
      } catch (err) {
        onToast('Não foi possível restaurar: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  }

  function deleteLog(id) {
    askConfirm('Excluir registro?', 'O registro será removido do espelho e do banco de horas.', 'Excluir', async () => {
      try { await api.deleteLog(id); setDetails(null); onToast('Registro excluído.', 'success'); }
      catch (err) { onToast(err.message, 'error'); }
    });
  }

  const evDetails = details ? evaluateLog(state, details, settings.tolerancia_min) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
          <div>
            <h2 className="font-bold text-base">Espelho de Ponto</h2>
            <p className="text-xs text-muted mt-0.5">Histórico de blocos encerrados. O realize é líquido, descontando pausas.</p>
          </div>
          <span className="text-xs text-muted">{logs.length} registro(s)</span>
        </div>

        <div className="flex flex-wrap items-end gap-3 mb-4">
          <div className="min-w-[160px]">
            <label className="field-label">Data</label>
            <input type="date" className="field-input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="min-w-[180px]">
            <label className="field-label">Área</label>
            <select className="field-input" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Todas</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => { setDate(''); setArea(''); }}>Limpar filtros</button>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th><th>Área</th><th>Previsto</th><th>Realizado (líquido)</th>
                <th>Status</th><th>Nota de Parada</th><th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {logs.length ? logs.map((l) => {
                const ev = evaluateLog(state, l, settings.tolerancia_min);
                const pauses = pauseDurationMs(l);
                return (
                  <tr key={l.id}>
                    <td className="tabular">{formatDateBR(l.data)}<span className="block text-xs text-muted mt-0.5">{DAY_NAMES[parseDateKey(l.data).getDay()]}</span></td>
                    <td>{l.area}</td>
                    <td className="tabular">{ev ? `${ev.plan.previsto_inicio} – ${ev.plan.previsto_fim}` : <span className="text-muted">Sem escala</span>}
                      {ev && <span className="block text-xs text-muted mt-0.5">{formatDuration(ev.plannedMs)} planejados</span>}
                    </td>
                    <td className="tabular">{clockOf(l.entrada_real)} – {clockOf(l.saida_real)}
                      <span className="block text-xs text-muted mt-0.5"><strong>{formatDuration(netMs(l))} líquidos</strong>{pauses > 0 ? ` · ${formatDuration(pauses)} de pausa` : ''}</span>
                    </td>
                    <td><StatusBadge status={l.status} />{l.hora_extra_autorizada && <span className="block text-xs text-muted mt-1">Extra autorizada</span>}</td>
                    <td className="max-w-[280px] break-words">{l.nota_parada || <span className="text-muted">—</span>}</td>
                    <td className="text-right whitespace-nowrap">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDetails(l)}>Detalhes</button>
                      <button type="button" className="btn btn-ghost btn-sm ml-1" onClick={() => deleteLog(l.id)}>Excluir</button>
                    </td>
                  </tr>
                );
              }) : <tr><td colSpan={7}><EmptyState className="border-0">Nenhum registro encontrado para os filtros selecionados.</EmptyState></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <h2 className="font-bold text-base">Dados &amp; Backup</h2>
        <p className="text-xs text-muted mt-0.5 mb-4">Seus dados ficam no Supabase; mantenha um backup JSON local por segurança.</p>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className="btn btn-secondary" onClick={exportCSV}>Exportar CSV</button>
          <button type="button" className="btn btn-secondary" onClick={exportJSON}>Backup JSON</button>
          <button type="button" className="btn btn-secondary" onClick={() => document.querySelector('#import-input').click()}>Restaurar JSON</button>
          <input id="import-input" type="file" accept=".json,application/json" className="hidden"
            onChange={(e) => { handleImport(e.target.files[0]); e.target.value = ''; }} />
        </div>
      </div>

      <Modal open={Boolean(details)} onClose={() => setDetails(null)} title="Detalhes do registro" wide
        footer={<>
          {details && <button type="button" className="btn btn-danger" onClick={() => deleteLog(details.id)}>Excluir registro</button>}
          <button type="button" className="btn btn-primary" onClick={() => setDetails(null)}>Fechar</button>
        </>}>
        {details && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
            <div className="rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Data / Área</span><strong>{formatDateBR(details.data)} · {details.area}</strong></div>
            <div className="rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Previsto</span><strong>{evDetails ? `${evDetails.plan.previsto_inicio} – ${evDetails.plan.previsto_fim} (${formatDuration(evDetails.plannedMs)})` : 'Sem escala'}</strong></div>
            <div className="rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Entrada real</span><strong>{formatDateBR(details.data)} {clockOf(details.entrada_real)}</strong></div>
            <div className="rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Saída real</span><strong>{clockOf(details.saida_real)}</strong></div>
            <div className="rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Líquido / Pausas</span><strong>{formatDuration(netMs(details))} / {formatDuration(pauseDurationMs(details))}</strong></div>
            <div className="rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Status</span><div className="mt-1"><StatusBadge status={details.status} /> {details.hora_extra_autorizada && <Badge tone="red">Extra autorizada</Badge>}</div></div>
            <div className="sm:col-span-2 rounded-lg bg-surface2 border border-line p-2.5">
              <span className="block text-xs text-muted">Pausas</span>
              <strong className="font-medium block mt-1">
                {details.pausas.length ? details.pausas.map((p, i) => (
                  <div key={i}>• {escapeHtml(p.motivo)}: {clockOf(p.inicio)} – {p.fim ? clockOf(p.fim) : 'em andamento'} ({formatDuration((p.fim ?? Date.now()) - p.inicio)})</div>
                )) : 'Nenhuma pausa'}
              </strong>
            </div>
            <div className="sm:col-span-2 rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Nota de parada</span><strong>{details.nota_parada || '—'}</strong></div>
            {evDetails && <div className="sm:col-span-2 rounded-lg bg-surface2 border border-line p-2.5"><span className="block text-xs text-muted">Janela de tolerância</span><strong>{evDetails.tol} min · {evDetails.plan.tipo_limite === 'flexivel' ? 'Flexível' : 'Rígido'} · Entrada {evDetails.entryOk ? 'OK' : 'fora'} · Saída {evDetails.exitOk ? 'OK' : 'fora'}</strong></div>}
          </div>
        )}
      </Modal>
    </div>
  );
}
