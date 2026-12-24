import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';

const EMPTY = { schedules: [], time_logs: [], atypical_days: [] };
const cacheKey = (userId) => `ponto_cache_${userId}`;
const seededKey = (userId) => `ponto_seeded_${userId}`;

export const SEED_BLOCKS = [
  { area: 'Estudos — Bloco 1', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '08:00', hora_fim: '09:30', tolerancia_min: 10, tipo_limite: 'rigido' },
  { area: 'Estudos — Bloco 2', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '09:45', hora_fim: '11:15', tolerancia_min: 10, tipo_limite: 'rigido' },
  { area: 'Projetos Dev / Código', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '14:00', hora_fim: '15:30', tolerancia_min: 10, tipo_limite: 'rigido' },
  { area: 'Trabalho / Aulas', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '15:45', hora_fim: '16:45', tolerancia_min: 10, tipo_limite: 'flexivel' },
  { area: 'Treino', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '17:00', hora_fim: '18:00', tolerancia_min: 10, tipo_limite: 'flexivel' },
];

export function mapSchedule(row) {
  return {
    ...row,
    dia_semana: Array.isArray(row.dia_semana) ? row.dia_semana.map(Number) : [],
    hora_inicio: String(row.hora_inicio || '00:00').slice(0, 5),
    hora_fim: String(row.hora_fim || '00:00').slice(0, 5),
    tolerancia_min: Number(row.tolerancia_min ?? 10),
  };
}
export function mapLog(row) {
  return {
    ...row,
    data: String(row.data).slice(0, 10),
    entrada_real: new Date(row.entrada_real).getTime(),
    saida_real: row.saida_real ? new Date(row.saida_real).getTime() : null,
    pausas: (Array.isArray(row.pausas) ? row.pausas : []).map((p) => ({
      inicio: Number(p.inicio),
      fim: p.fim == null ? null : Number(p.fim),
      motivo: String(p.motivo || 'Outro'),
    })),
    previsto_inicio: row.previsto_inicio ? String(row.previsto_inicio).slice(0, 5) : null,
    previsto_fim: row.previsto_fim ? String(row.previsto_fim).slice(0, 5) : null,
    tolerancia_min: row.tolerancia_min == null ? null : Number(row.tolerancia_min),
    hora_extra_autorizada: Boolean(row.hora_extra_autorizada),
    nota_parada: String(row.nota_parada || ''),
  };
}
export function mapAtypical(row) {
  return {
    ...row,
    data: String(row.data).slice(0, 10),
    blocks: (Array.isArray(row.blocks) ? row.blocks : []).map(mapSchedule),
  };
}
export function serializeLog(log, userId) {
  return {
    id: log.id,
    user_id: userId,
    data: log.data,
    schedule_id: log.schedule_id || null,
    area: log.area,
    entrada_real: new Date(log.entrada_real).toISOString(),
    saida_real: log.saida_real != null ? new Date(log.saida_real).toISOString() : null,
    pausas: log.pausas || [],
    status: log.status,
    hora_extra_autorizada: Boolean(log.hora_extra_autorizada),
    nota_parada: log.nota_parada || '',
    previsto_inicio: log.previsto_inicio || null,
    previsto_fim: log.previsto_fim || null,
    tolerancia_min: log.tolerancia_min ?? null,
    tipo_limite: log.tipo_limite || null,
  };
}

function readCache(userId) {
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw);
    return {
      schedules: (parsed.schedules || []).map(mapSchedule),
      time_logs: (parsed.time_logs || []).map(mapLog),
      atypical_days: (parsed.atypical_days || []).map(mapAtypical),
    };
  } catch {
    return EMPTY;
  }
}
function writeCache(userId, state) {
  try { localStorage.setItem(cacheKey(userId), JSON.stringify(state)); } catch { /* ignore */ }
}

export function useAppData(user) {
  const userId = user?.id || null;
  const [state, setState] = useState(() => (userId ? readCache(userId) : EMPTY));
  const [loading, setLoading] = useState(Boolean(userId));
  const [offline, setOffline] = useState(!navigator.onLine);
  const [error, setError] = useState(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const load = useCallback(async () => {
    if (!userId) { setState(EMPTY); setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const [sched, logs, atypical] = await Promise.all([
        supabase.from('schedules').select('*').eq('user_id', userId).order('hora_inicio'),
        supabase.from('time_logs').select('*').eq('user_id', userId).order('entrada_real', { ascending: false }),
        supabase.from('atypical_days').select('*').eq('user_id', userId),
      ]);
      const firstErr = sched.error || logs.error || atypical.error;
      if (firstErr) throw firstErr;

      let schedules = (sched.data || []).map(mapSchedule);
      const timeLogs = (logs.data || []).map(mapLog);
      const atypicalDays = (atypical.data || []).map(mapAtypical);

      // Seed apenas no primeiro acesso de cada conta vazia
      if (!localStorage.getItem(seededKey(userId)) && schedules.length === 0 && timeLogs.length === 0) {
        const { data: inserted, error: seedErr } = await supabase
          .from('schedules')
          .insert(SEED_BLOCKS.map((b) => ({ ...b, user_id: userId })))
          .select();
        if (!seedErr) {
          schedules = (inserted || []).map(mapSchedule);
          localStorage.setItem(seededKey(userId), '1');
        }
      }
      localStorage.setItem(seededKey(userId), '1');
      const next = { schedules, time_logs: timeLogs, atypical_days: atypicalDays };
      setState(next);
      writeCache(userId, next);
      setOffline(false);
    } catch (err) {
      setError(err);
      setOffline(!navigator.onLine);
      setState(readCache(userId)); // mantém último snapshot local para consulta offline
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onOnline = () => { setOffline(false); load(); };
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [load]);

  const commit = useCallback((next) => {
    setState(next);
    stateRef.current = next;
    if (userId) writeCache(userId, next);
  }, [userId]);

  /* -------------------- mutations -------------------- */
  const createLog = useCallback(async (log) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { data, error: err } = await supabase
      .from('time_logs')
      .insert(serializeLog({ ...log, id: undefined }, userId))
      .select()
      .single();
    if (err) throw err;
    const mapped = mapLog(data);
    commit({ ...stateRef.current, time_logs: [mapped, ...stateRef.current.time_logs] });
    return mapped;
  }, [userId, commit]);

  const updateLog = useCallback(async (id, patch) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const payload = {};
    for (const [k, v] of Object.entries(patch)) {
      payload[k] = (k === 'entrada_real' || k === 'saida_real') && v != null
        ? new Date(v).toISOString()
        : v;
    }
    const { data, error: err } = await supabase
      .from('time_logs')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (err) throw err;
    const mapped = mapLog(data);
    commit({
      ...stateRef.current,
      time_logs: stateRef.current.time_logs.map((l) => (l.id === id ? mapped : l)),
    });
    return mapped;
  }, [userId, commit]);

  const deleteLog = useCallback(async (id) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { error: err } = await supabase.from('time_logs').delete().eq('id', id).eq('user_id', userId);
    if (err) throw err;
    commit({ ...stateRef.current, time_logs: stateRef.current.time_logs.filter((l) => l.id !== id) });
  }, [userId, commit]);

  const createSchedule = useCallback(async (schedule) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { data, error: err } = await supabase
      .from('schedules')
      .insert({ ...schedule, user_id: userId })
      .select()
      .single();
    if (err) throw err;
    const mapped = mapSchedule(data);
    commit({ ...stateRef.current, schedules: [...stateRef.current.schedules, mapped] });
    return mapped;
  }, [userId, commit]);

  const updateSchedule = useCallback(async (id, patch) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { data, error: err } = await supabase
      .from('schedules')
      .update(patch)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (err) throw err;
    const mapped = mapSchedule(data);
    commit({
      ...stateRef.current,
      schedules: stateRef.current.schedules.map((s) => (s.id === id ? mapped : s)),
    });
    return mapped;
  }, [userId, commit]);

  const deleteSchedule = useCallback(async (id) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { error: err } = await supabase.from('schedules').delete().eq('id', id).eq('user_id', userId);
    if (err) throw err;
    commit({ ...stateRef.current, schedules: stateRef.current.schedules.filter((s) => s.id !== id) });
  }, [userId, commit]);

  const applyToleranceToAll = useCallback(async (tolerancia_min) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { data, error: err } = await supabase
      .from('schedules')
      .update({ tolerancia_min })
      .eq('user_id', userId)
      .select();
    if (err) throw err;
    commit({
      ...stateRef.current,
      schedules: (data || []).map(mapSchedule),
    });
  }, [userId, commit]);

  const upsertAtypical = useCallback(async (dateKey, blocks) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const cleanBlocks = blocks.map((b) => ({
      id: b.id,
      area: b.area,
      dia_semana: b.dia_semana || [parseDateKeyLocal(dateKey)],
      hora_inicio: b.hora_inicio,
      hora_fim: b.hora_fim,
      tolerancia_min: b.tolerancia_min ?? 10,
      tipo_limite: b.tipo_limite || 'rigido',
    }));
    const { data, error: err } = await supabase
      .from('atypical_days')
      .upsert({ user_id: userId, data: dateKey, blocks: cleanBlocks }, { onConflict: 'user_id,data' })
      .select()
      .single();
    if (err) throw err;
    const mapped = mapAtypical(data);
    const rest = stateRef.current.atypical_days.filter((r) => r.data !== dateKey);
    commit({ ...stateRef.current, atypical_days: [...rest, mapped] });
    return mapped;
  }, [userId, commit]);

  const deleteAtypical = useCallback(async (dateKey) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const { error: err } = await supabase
      .from('atypical_days')
      .delete()
      .eq('user_id', userId)
      .eq('data', dateKey);
    if (err) throw err;
    commit({ ...stateRef.current, atypical_days: stateRef.current.atypical_days.filter((r) => r.data !== dateKey) });
  }, [userId, commit]);

  const restoreBackup = useCallback(async (backup) => {
    if (!userId) throw new Error('Usuário não autenticado.');
    const schedules = Array.isArray(backup.schedules) ? backup.schedules : [];
    const logs = Array.isArray(backup.time_logs) ? backup.time_logs : [];
    const atypical = Array.isArray(backup.atypical_days) ? backup.atypical_days : [];

    // Remove dados atuais do usuário e reinsere o backup (RLS limita ao próprio user_id)
    for (const table of ['time_logs', 'atypical_days', 'schedules']) {
      const { error: err } = await supabase.from(table).delete().eq('user_id', userId);
      if (err) throw err;
    }
    let insertedSchedules = [];
    if (schedules.length) {
      const { data, error: err } = await supabase.from('schedules').insert(
        schedules.map((s) => ({
          id: s.id, user_id: userId, area: s.area, dia_semana: s.dia_semana || [],
          hora_inicio: String(s.hora_inicio || s.previsto_inicio || '00:00').slice(0, 5),
          hora_fim: String(s.hora_fim || s.previsto_fim || '00:01').slice(0, 5),
          tolerancia_min: s.tolerancia_min ?? 10,
          tipo_limite: s.tipo_limite || 'rigido',
        }))
      ).select();
      if (err) throw err;
      insertedSchedules = (data || []).map(mapSchedule);
    }
    const validScheduleIds = new Set(insertedSchedules.map((s) => s.id));
    let insertedLogs = [];
    if (logs.length) {
      const { data, error: err } = await supabase.from('time_logs').insert(
        logs.map((l) => serializeLog({
          ...l,
          entrada_real: new Date(l.entrada_real).getTime(),
          saida_real: l.saida_real ? new Date(l.saida_real).getTime() : null,
          schedule_id: validScheduleIds.has(l.schedule_id) ? l.schedule_id : null,
        }, userId))
      ).select();
      if (err) throw err;
      insertedLogs = (data || []).map(mapLog);
    }
    let insertedAtypical = [];
    if (atypical.length) {
      const { data, error: err } = await supabase.from('atypical_days').insert(
        atypical.map((a) => ({
          user_id: userId,
          data: String(a.data).slice(0, 10),
          blocks: (a.blocks || []).map((b) => ({
            ...b,
            hora_inicio: String(b.hora_inicio || '00:00').slice(0, 5),
            hora_fim: String(b.hora_fim || '00:01').slice(0, 5),
          })),
        }))
      ).select();
      if (err) throw err;
      insertedAtypical = (data || []).map(mapAtypical);
    }
    const next = { schedules: insertedSchedules, time_logs: insertedLogs, atypical_days: insertedAtypical };
    commit(next);
    return next;
  }, [userId, commit]);

  return {
    state, loading, offline, error, refresh: load,
    createLog, updateLog, deleteLog,
    createSchedule, updateSchedule, deleteSchedule, applyToleranceToAll,
    upsertAtypical, deleteAtypical, restoreBackup,
  };
}

function parseDateKeyLocal(key) {
  const [y, m, d] = String(key).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}
