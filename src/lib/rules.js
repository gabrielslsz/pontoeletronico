import {
  MINUTE, WARNING_MIN, DAY_MS, hmToMinutes, toDateKey, parseDateKey,
  minutesOnDate, eachDate, formatDuration
} from './time.js';

export const DEFAULT_TOLERANCE = 10;

export const getAtypicalRow = (state, dateKey) =>
  (state.atypical_days || []).find((r) => r.data === dateKey) || null;

export const getEffectiveSchedules = (state, dateKey) => {
  const row = getAtypicalRow(state, dateKey);
  if (row) {
    return (row.blocks || []).slice()
      .sort((a, b) => hmToMinutes(a.hora_inicio) - hmToMinutes(b.hora_inicio));
  }
  const dow = parseDateKey(dateKey).getDay();
  return (state.schedules || [])
    .filter((s) => (s.dia_semana || []).includes(dow))
    .sort((a, b) => hmToMinutes(a.hora_inicio) - hmToMinutes(b.hora_inicio));
};

export const getActiveLog = (state) =>
  (state.time_logs || []).find((l) => l.saida_real == null) || null;

export const getActivePause = (log) =>
  (log?.pausas || []).find((p) => p.fim == null) || null;

export const getLogPlan = (state, log) => {
  if (!log) return null;
  if (log.previsto_inicio && log.previsto_fim) {
    return {
      id: log.schedule_id,
      area: log.area,
      previsto_inicio: String(log.previsto_inicio).slice(0, 5),
      previsto_fim: String(log.previsto_fim).slice(0, 5),
      tolerancia_min: log.tolerancia_min ?? DEFAULT_TOLERANCE,
      tipo_limite: log.tipo_limite || 'rigido',
    };
  }
  const s = getEffectiveSchedules(state, log.data).find((x) => x.id === log.schedule_id);
  if (!s) return null;
  return { ...s, previsto_inicio: s.hora_inicio, previsto_fim: s.hora_fim };
};

export const pauseDurationMs = (log, upTo = Date.now()) => {
  let total = 0;
  for (const p of log.pausas || []) {
    const end = p.fim != null ? p.fim : upTo;
    if (end > p.inicio) total += end - p.inicio;
  }
  return total;
};

export const netMs = (log, now = Date.now()) => {
  const end = log.saida_real != null ? log.saida_real : now;
  return Math.max(0, (end - log.entrada_real) - pauseDurationMs(log, end));
};

export const toleranceOf = (plan, globalTolerance = DEFAULT_TOLERANCE) =>
  plan.tolerancia_min ?? globalTolerance;

export const flexibleGraceMs = (plan, globalTolerance = DEFAULT_TOLERANCE) =>
  plan.tipo_limite === 'flexivel' ? toleranceOf(plan, globalTolerance) * MINUTE : 0;

export function classifyEntrance(entradaReal, plan, globalTolerance = DEFAULT_TOLERANCE) {
  const tol = toleranceOf(plan, globalTolerance);
  const start = minutesOnDate(toDateKey(entradaReal), plan.previsto_inicio);
  const diffMin = Math.round((entradaReal - start) / MINUTE);
  if (diffMin > tol) return { onTime: false, late: true, diffMin };
  return { onTime: true, late: false, diffMin };
}

export function computeFinalStatus(log, plan = getLogPlan(log), globalTolerance = DEFAULT_TOLERANCE) {
  if (!plan || log.saida_real == null) return 'em_andamento';
  const tol = toleranceOf(plan, globalTolerance);
  const start = minutesOnDate(log.data, plan.previsto_inicio);
  const end = minutesOnDate(log.data, plan.previsto_fim);
  if (log.saida_real > end + flexibleGraceMs(plan, globalTolerance)) return 'hora_extra';
  if (log.entrada_real > start + tol * MINUTE) return 'atraso';
  return 'no_horario';
}

export function evaluateLog(state, log, globalTolerance = DEFAULT_TOLERANCE) {
  const plan = getLogPlan(state, log);
  if (!plan || log.saida_real == null) return null;
  const tol = toleranceOf(plan, globalTolerance);
  const start = minutesOnDate(log.data, plan.previsto_inicio);
  const end = minutesOnDate(log.data, plan.previsto_fim);
  const entryDiff = log.entrada_real - start;
  const exitDiff = log.saida_real - end;
  const grace = flexibleGraceMs(plan, globalTolerance);
  const entryOk = entryDiff >= -tol * MINUTE && entryDiff <= tol * MINUTE;
  const exitOk = exitDiff >= -tol * MINUTE && exitDiff <= grace;
  const plannedMs = Math.max(0, end - start);
  const realizedMs = netMs(log);
  return {
    plan, tol, start, end, entryDiff, exitDiff,
    entryOk, exitOk, adherent: entryOk && exitOk,
    overtime: exitDiff > grace, plannedMs, realizedMs,
    balanceMs: realizedMs - plannedMs,
  };
}

export function findExpectedSchedule(state, dateKey, now, globalTolerance = DEFAULT_TOLERANCE) {
  const plans = getEffectiveSchedules(state, dateKey);
  const current = plans.find((s) => {
    const start = minutesOnDate(dateKey, s.hora_inicio);
    const end = minutesOnDate(dateKey, s.hora_fim);
    const tol = toleranceOf(s, globalTolerance);
    return now >= start - tol * MINUTE && now <= end;
  });
  if (current) return { schedule: current, kind: 'current' };
  const next = plans.find((s) => minutesOnDate(dateKey, s.hora_inicio) > now) || null;
  return { schedule: next, kind: 'next' };
}

export function getVisualLevel(state, active, now, globalTolerance = DEFAULT_TOLERANCE) {
  if (!active) return 'none';
  const plan = getLogPlan(state, active);
  if (!plan) return 'none';
  const end = minutesOnDate(active.data, plan.previsto_fim);
  if (now >= end) return 'danger';
  if (now >= end - WARNING_MIN * MINUTE) return 'warning';
  return 'active';
}

export function getPeriodRange(period, now = Date.now()) {
  const today = toDateKey(now);
  const d = new Date(now);
  if (period === 'semana') {
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { start: toDateKey(monday), end: toDateKey(sunday), plannedEnd: today };
  }
  if (period === 'mes') {
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start: toDateKey(first), end: toDateKey(last), plannedEnd: today };
  }
  return { start: today, end: today, plannedEnd: today };
}

export function computeBanco(state, period, now = Date.now(), globalTolerance = DEFAULT_TOLERANCE) {
  const base = getPeriodRange(period, now);
  const logs = (state.time_logs || [])
    .filter((l) => l.saida_real != null && l.data >= base.start && l.data <= base.end);
  const range = { ...base };
  if (period === 'tudo' && logs.length) {
    range.start = logs.map((l) => l.data).sort()[0];
    const cutoff = new Date(now - 730 * DAY_MS);
    if (range.start < toDateKey(cutoff)) range.start = toDateKey(cutoff);
  }

  const byArea = new Map();
  const ensureArea = (area) => {
    if (!byArea.has(area)) byArea.set(area, { area, plannedMs: 0, realizedMs: 0, count: 0 });
    return byArea.get(area);
  };
  eachDate(range.start, range.plannedEnd, (key) => {
    for (const s of getEffectiveSchedules(state, key)) {
      ensureArea(s.area).plannedMs += Math.max(0, hmToMinutes(s.hora_fim) - hmToMinutes(s.hora_inicio)) * MINUTE;
    }
  });

  let adherentCount = 0, onTimeEntries = 0, onTimeExits = 0, overtimeCount = 0, totalRealized = 0;
  for (const log of logs) {
    const row = ensureArea(log.area);
    const ev = evaluateLog(state, log, globalTolerance);
    const realized = ev ? ev.realizedMs : netMs(log);
    row.realizedMs += realized;
    row.count += 1;
    totalRealized += realized;
    if (ev?.adherent) adherentCount += 1;
    if (ev?.entryOk) onTimeEntries += 1;
    if (ev?.exitOk) onTimeExits += 1;
    if (ev?.overtime) overtimeCount += 1;
  }

  const areas = Array.from(byArea.values())
    .sort((a, b) => b.plannedMs - a.plannedMs || a.area.localeCompare(b.area));
  const totalPlanned = areas.reduce((s, r) => s + r.plannedMs, 0);
  const adherence = logs.length ? Math.round((adherentCount / logs.length) * 100) : null;

  return {
    range, logs, areas,
    totalPlanned, totalRealized,
    balanceMs: totalRealized - totalPlanned,
    adherence, adherentCount, onTimeEntries, onTimeExits, overtimeCount,
    plannedLabel: formatDuration(totalPlanned),
    realizedLabel: formatDuration(totalRealized),
  };
}
