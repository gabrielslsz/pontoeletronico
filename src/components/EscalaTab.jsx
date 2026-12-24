import { useEffect, useState } from 'react';
import { DAY_NAMES, MINUTE, formatDuration, hmToMinutes, longDateBR, todayKey } from '../lib/time.js';
import { getAtypicalRow, getEffectiveSchedules } from '../lib/rules.js';
import { Badge, EmptyState } from './ui.jsx';

const newId = () => (crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`);

function ScheduleList({ items, mode, onEdit, onDelete }) {
  if (!items.length) return <EmptyState>Nenhum bloco nesta escala.</EmptyState>;
  return (
    <div className="flex flex-col gap-2.5">
      {items.map((s) => (
        <div key={s.id} className="grid grid-cols-1 sm:grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-line bg-surface2 px-3.5 py-3">
          <div>
            <div className="tabular font-bold text-sm">{s.hora_inicio} – {s.hora_fim}</div>
            <div className="text-xs text-muted">{mode === 'standard' ? (s.dia_semana.length ? s.dia_semana.slice().sort((a, b) => a - b).map((d) => DAY_NAMES[d]).join(' ') : 'Sem dias') : 'Somente hoje'}</div>
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate">{s.area}</div>
            <div className="flex flex-wrap gap-1.5 mt-1">
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface3 text-muted">{formatDuration(Math.max(0, (hmToMinutes(s.hora_fim) - hmToMinutes(s.hora_inicio)) * MINUTE))}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface3 text-muted">Tol. {s.tolerancia_min} min</span>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface3 text-muted">{s.tipo_limite === 'flexivel' ? 'Flexível' : 'Rígido'}</span>
            </div>
          </div>
          <div className="flex gap-1.5">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit(s)}>Editar</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDelete(s)}>Excluir</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function EscalaTab({ state, settings, onSettings, onToast, askConfirm, api }) {
  const key = todayKey();
  const atypicalRow = getAtypicalRow(state, key);
  const effective = getEffectiveSchedules(state, key);
  const [tolInput, setTolInput] = useState(settings.tolerancia_min);
  const [applyAll, setApplyAll] = useState(true);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setTolInput(settings.tolerancia_min); }, [settings.tolerancia_min]);

  function openForm(mode, schedule = null) {
    setFormError('');
    setForm({
      mode,
      editId: schedule?.id || null,
      area: schedule?.area || '',
      hora_inicio: schedule?.hora_inicio || '',
      hora_fim: schedule?.hora_fim || '',
      tolerancia_min: schedule?.tolerancia_min ?? settings.tolerancia_min,
      tipo_limite: schedule?.tipo_limite || 'rigido',
      dia_semana: schedule?.dia_semana ? [...schedule.dia_semana] : [1, 2, 3, 4, 5],
    });
  }
  const closeForm = () => { setForm(null); setFormError(''); };

  async function run(fn, successMsg) {
    setBusy(true);
    try { await fn(); onToast(successMsg, 'success'); }
    catch (err) { onToast(err.message || 'Erro ao salvar.', 'error'); }
    finally { setBusy(false); }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    const area = form.area.trim();
    const { hora_inicio, hora_fim, tolerancia_min, tipo_limite, dia_semana, mode, editId } = form;
    const toMin = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
    if (!area) return setFormError('Informe a área/atividade.');
    if (!hora_inicio || !hora_fim || toMin(hora_fim) <= toMin(hora_inicio)) return setFormError('O horário de fim deve ser posterior ao início.');
    if (!Number.isFinite(Number(tolerancia_min)) || tolerancia_min < 0 || tolerancia_min > 120) return setFormError('A tolerância deve ficar entre 0 e 120 minutos.');
    if (mode === 'standard' && !dia_semana.length) return setFormError('Selecione ao menos um dia da semana.');

    const payload = {
      area: area.slice(0, 60), hora_inicio, hora_fim,
      tolerancia_min: Number(tolerancia_min), tipo_limite,
      dia_semana: mode === 'atypical' ? [new Date().getDay()] : dia_semana,
    };

    if (mode === 'standard') {
      await run(() => (editId ? api.updateSchedule(editId, payload) : api.createSchedule(payload)), 'Escala atualizada.');
    } else {
      const blocks = effective.map((s) => ({ ...s, dia_semana: [...s.dia_semana] }));
      if (editId) {
        const idx = blocks.findIndex((s) => s.id === editId);
        if (idx >= 0) blocks[idx] = { ...blocks[idx], ...payload };
      } else {
        blocks.push({ id: newId(), ...payload });
      }
      blocks.sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
      await run(() => api.upsertAtypical(key, blocks), 'Horário de hoje atualizado.');
    }
    closeForm();
  }

  function handleDelete(mode, s) {
    askConfirm('Excluir bloco?', 'Esta ação não apaga os registros de ponto já feitos.', 'Excluir', async () => {
      if (mode === 'standard') await run(() => api.deleteSchedule(s.id), 'Bloco excluído.');
      else {
        const blocks = effective.filter((b) => b.id !== s.id).map((b) => ({ ...b, dia_semana: [...b.dia_semana] }));
        await run(() => api.upsertAtypical(key, blocks), 'Bloco de hoje removido.');
      }
    });
  }

  function handleAtypicalToggle(checked) {
    if (checked) {
      const blocks = effective.map((s) => ({ ...s, dia_semana: [...s.dia_semana] }));
      run(() => api.upsertAtypical(key, blocks), 'Modo Dia Atípico ativado.');
    } else {
      askConfirm('Desativar Dia Atípico?', 'Os horários de hoje voltarão a seguir a escala padrão.', 'Restaurar',
        () => run(() => api.deleteAtypical(key), 'Escala padrão restaurada para hoje.'));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <h2 className="font-bold text-base">Configurações globais</h2>
        <p className="text-xs text-muted mt-0.5 mb-4">Tolerância padrão aplicada aos novos blocos e à janela de entrada.</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2.5">
            <label htmlFor="global-tol" className="text-sm font-semibold text-muted">Tolerância (min)</label>
            <input id="global-tol" type="number" min="0" max="120" className="field-input !w-24" value={tolInput}
              onChange={(e) => setTolInput(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted pb-2.5 cursor-pointer">
            <input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} />
            Aplicar também aos blocos existentes
          </label>
          <button type="button" disabled={busy} className="btn btn-primary" onClick={() => run(async () => {
            const tol = Number(tolInput);
            if (!Number.isFinite(tol) || tol < 0 || tol > 120) throw new Error('Tolerância inválida (0 a 120 min).');
            onSettings({ tolerancia_min: tol });
            if (applyAll) await api.applyToleranceToAll(tol);
          }, 'Configurações salvas.')}>Salvar</button>
        </div>
      </div>

      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
          <div>
            <h2 className="font-bold text-base">Escala Padrão Semanal</h2>
            <p className="text-xs text-muted mt-0.5">Blocos fixos que se repetem nos dias selecionados.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openForm('standard')}>+ Novo bloco</button>
        </div>

        {form && (
          <form onSubmit={handleSubmit} className="rounded-xl bg-surface2 border border-line-strong p-4 mb-4 anim-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm">{form.editId ? `Editar bloco ${form.mode === 'atypical' ? 'de hoje' : 'da escala'}` : `Novo bloco ${form.mode === 'atypical' ? 'avulso (hoje)' : 'da escala'}`}</h3>
              <button type="button" onClick={closeForm} className="text-muted hover:text-ink">✕</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2">
                <label className="field-label">Área / Atividade</label>
                <input className="field-input" maxLength={60} required value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Ex.: Estudos — Bloco 1" list="area-list" />
                <datalist id="area-list">
                  {[...new Set([...state.schedules.map((s) => s.area), ...state.time_logs.map((l) => l.area)])].map((a) => <option key={a} value={a} />)}
                </datalist>
              </div>
              <div>
                <label className="field-label">Início</label>
                <input className="field-input" type="time" required value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Fim</label>
                <input className="field-input" type="time" required value={form.hora_fim} onChange={(e) => setForm({ ...form, hora_fim: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Tolerância (min)</label>
                <input className="field-input" type="number" min="0" max="120" required value={form.tolerancia_min} onChange={(e) => setForm({ ...form, tolerancia_min: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Tipo de limite</label>
                <select className="field-input" value={form.tipo_limite} onChange={(e) => setForm({ ...form, tipo_limite: e.target.value })}>
                  <option value="rigido">Rígido</option>
                  <option value="flexivel">Flexível</option>
                </select>
              </div>
              <div className="col-span-2 sm:col-span-4">
                <span className="field-label">Dias da semana</span>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_NAMES.map((label, dow) => (
                    <label key={dow} className={`cursor-pointer ${form.mode === 'atypical' ? 'opacity-60' : ''}`}>
                      <input type="checkbox" className="sr-only" checked={form.dia_semana.includes(dow)} disabled={form.mode === 'atypical'}
                        onChange={(e) => setForm({ ...form, dia_semana: e.target.checked ? [...form.dia_semana, dow] : form.dia_semana.filter((d) => d !== dow) })} />
                      <span className={`inline-block px-3 py-1.5 rounded-lg border text-xs font-semibold ${form.dia_semana.includes(dow) ? 'bg-accent border-accent text-white' : 'bg-surface border-line-strong text-muted'}`}>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            {formError && <p className="text-xs font-semibold text-danger mt-3">{formError}</p>}
            <div className="flex justify-end gap-2.5 mt-4">
              <button type="button" className="btn btn-ghost" onClick={closeForm}>Cancelar</button>
              <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Salvando...' : 'Salvar bloco'}</button>
            </div>
          </form>
        )}

        <ScheduleList items={state.schedules.slice().sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))}
          mode="standard" onEdit={(s) => openForm('standard', s)} onDelete={(s) => handleDelete('standard', s)} />
      </div>

      <div className="rounded-2xl bg-surface border border-line p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
          <div>
            <h2 className="font-bold text-base">Modo Dia Atípico</h2>
            <p className="text-xs text-muted mt-0.5">Ajuste os horários apenas de <strong>{longDateBR(key)}</strong>, sem alterar a escala padrão.</p>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer text-sm font-semibold">
            <input type="checkbox" className="sr-only" checked={Boolean(atypicalRow)} onChange={(e) => handleAtypicalToggle(e.target.checked)} />
            <span className={`relative w-10 h-6 rounded-full transition ${atypicalRow ? 'bg-[color-mix(in_srgb,var(--purple)_25%,transparent)] border border-purple' : 'bg-surface3 border border-line-strong'}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform ${atypicalRow ? 'translate-x-4 bg-purple' : 'bg-muted'}`} />
            </span>
            <span>Ativar</span>
          </label>
        </div>
        {atypicalRow && (
          <div className="anim-in">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-3 border-b border-line">
              <span className="text-xs text-muted">{effective.length} bloco(s) personalizado(s) para hoje</span>
              <div className="flex gap-2">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openForm('atypical')}>+ Bloco avulso</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => askConfirm('Restaurar escala padrão?', 'Os ajustes de hoje serão descartados.', 'Restaurar',
                  () => run(() => api.deleteAtypical(key), 'Escala padrão restaurada para hoje.'))}>Restaurar escala padrão</button>
              </div>
            </div>
            <ScheduleList items={effective} mode="atypical" onEdit={(s) => openForm('atypical', s)} onDelete={(s) => handleDelete('atypical', s)} />
          </div>
        )}
      </div>
    </div>
  );
}
