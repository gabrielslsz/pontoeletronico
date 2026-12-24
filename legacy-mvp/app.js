/* ============================================================
   Ponto Eletrônico Pessoal — MVP Local
   Persistência 100% localStorage · Sem dependências externas
   ============================================================ */
(() => {
  'use strict';

  const STORAGE_KEY = 'ponto_eletronico_v1';
  const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const PAUSE_REASONS = ['Água/Banheiro', 'Descanso de tela', 'Imprevisto', 'Outro'];
  const WARNING_MIN = 5;
  const MINUTE = 60000;

  /* -------------------- Helpers de tempo -------------------- */
  const pad = (n) => String(n).padStart(2, '0');
  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  const hmToMinutes = (hm) => {
    const [h, m] = String(hm || '00:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const minutesToHM = (total) => {
    const m = ((Math.round(total) % 1440) + 1440) % 1440;
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  };
  const toDateKey = (ts) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const parseDateKey = (key) => {
    const [y, m, d] = String(key).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const todayKey = () => toDateKey(Date.now());
  const minutesOnDate = (dateKey, hm) => parseDateKey(dateKey).getTime() + hmToMinutes(hm) * MINUTE;
  const formatDuration = (ms) => {
    const total = Math.max(0, Math.round(ms / MINUTE));
    return `${Math.floor(total / 60)}:${pad(total % 60)}`;
  };
  const signedDuration = (ms) => {
    const total = Math.round(ms / MINUTE);
    const sign = total < 0 ? '-' : '+';
    const abs = Math.abs(total);
    return `${sign}${Math.floor(abs / 60)}:${pad(abs % 60)}`;
  };
  const clockOf = (ts) => {
    const d = new Date(ts);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const formatDateBR = (dateKey) => {
    const d = parseDateKey(dateKey);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };
  const longDateBR = (dateKey) => {
    const d = parseDateKey(dateKey);
    return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  };
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

  /* -------------------- Store & Seed -------------------- */
  const defaultSettings = () => ({ tolerancia_min: 10, theme: 'dark' });

  const seedData = () => ({
    version: 1,
    settings: defaultSettings(),
    schedules: [
      { id: uid(), area: 'Estudos — Bloco 1', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '08:00', hora_fim: '09:30', tolerancia_min: 10, tipo_limite: 'rigido' },
      { id: uid(), area: 'Estudos — Bloco 2', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '09:45', hora_fim: '11:15', tolerancia_min: 10, tipo_limite: 'rigido' },
      { id: uid(), area: 'Projetos Dev / Código', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '14:00', hora_fim: '15:30', tolerancia_min: 10, tipo_limite: 'rigido' },
      { id: uid(), area: 'Trabalho / Aulas', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '15:45', hora_fim: '16:45', tolerancia_min: 10, tipo_limite: 'flexivel' },
      { id: uid(), area: 'Treino', dia_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '17:00', hora_fim: '18:00', tolerancia_min: 10, tipo_limite: 'flexivel' }
    ],
    time_logs: [],
    atypical_days: {}
  });

  function normalize(raw) {
    const base = seedData();
    if (!raw || typeof raw !== 'object') return base;
    const d = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    return {
      version: 1,
      settings: {
        tolerancia_min: Number.isFinite(Number(d.settings?.tolerancia_min)) ? Math.max(0, Number(d.settings.tolerancia_min)) : 10,
        theme: d.settings?.theme === 'light' ? 'light' : 'dark'
      },
      schedules: Array.isArray(d.schedules) ? d.schedules.map(sanitizeSchedule).filter(Boolean) : [],
      time_logs: Array.isArray(d.time_logs) ? d.time_logs.map(sanitizeLog).filter(Boolean) : [],
      atypical_days: d.atypical_days && typeof d.atypical_days === 'object' ? d.atypical_days : {}
    };
  }
  function sanitizeSchedule(s) {
    if (!s || typeof s !== 'object' || !s.hora_inicio || !s.hora_fim) return null;
    return {
      id: s.id || uid(),
      area: String(s.area || 'Sem área').slice(0, 60),
      dia_semana: Array.isArray(s.dia_semana) ? [...new Set(s.dia_semana.map(Number).filter((n) => n >= 0 && n <= 6))] : [],
      hora_inicio: s.hora_inicio,
      hora_fim: s.hora_fim,
      tolerancia_min: Number.isFinite(Number(s.tolerancia_min)) ? Math.max(0, Number(s.tolerancia_min)) : 10,
      tipo_limite: s.tipo_limite === 'flexivel' ? 'flexivel' : 'rigido'
    };
  }
  function sanitizeLog(l) {
    if (!l || typeof l !== 'object' || !l.entrada_real) return null;
    return {
      id: l.id || uid(),
      data: l.data || toDateKey(l.entrada_real),
      schedule_id: l.schedule_id || '',
      area: String(l.area || 'Sem área').slice(0, 60),
      entrada_real: Number(l.entrada_real),
      saida_real: l.saida_real == null ? null : Number(l.saida_real),
      pausas: Array.isArray(l.pausas) ? l.pausas.map((p) => ({
        inicio: Number(p.inicio), fim: p.fim == null ? null : Number(p.fim), motivo: String(p.motivo || 'Outro')
      })).filter((p) => Number.isFinite(p.inicio)) : [],
      status: ['no_horario', 'atraso', 'hora_extra', 'em_andamento'].includes(l.status) ? l.status : 'no_horario',
      hora_extra_autorizada: Boolean(l.hora_extra_autorizada),
      nota_parada: String(l.nota_parada || ''),
      previsto_inicio: l.previsto_inicio || null,
      previsto_fim: l.previsto_fim || null,
      tolerancia_min: l.tolerancia_min == null ? null : Number(l.tolerancia_min),
      tipo_limite: l.tipo_limite === 'flexivel' ? 'flexivel' : 'rigido'
    };
  }

  let data;
  let needsSeedSave = false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) data = normalize(JSON.parse(raw));
    else { data = seedData(); needsSeedSave = true; }
  } catch (err) {
    console.error('Falha ao carregar dados locais:', err);
    data = seedData();
    needsSeedSave = true;
  }
  const saveData = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (err) { toast('Não foi possível salvar no localStorage: ' + err.message, 'error'); }
  };

  /* -------------------- Regras de negócio -------------------- */
  const getActiveLog = () => data.time_logs.find((l) => l.saida_real == null) || null;
  const getActivePause = (log) => (log?.pausas || []).find((p) => p.fim == null) || null;
  const hasAtypical = (dateKey) => Boolean(data.atypical_days[dateKey]);
  const getEffectiveSchedules = (dateKey) => {
    if (hasAtypical(dateKey)) {
      return data.atypical_days[dateKey].slice().sort((a, b) => hmToMinutes(a.hora_inicio) - hmToMinutes(b.hora_inicio));
    }
    const dow = parseDateKey(dateKey).getDay();
    return data.schedules.filter((s) => s.dia_semana.includes(dow))
      .sort((a, b) => hmToMinutes(a.hora_inicio) - hmToMinutes(b.hora_inicio));
  };
  const getLogPlan = (log) => {
    if (!log) return null;
    if (log.previsto_inicio && log.previsto_fim) {
      return {
        id: log.schedule_id,
        area: log.area,
        previsto_inicio: log.previsto_inicio,
        previsto_fim: log.previsto_fim,
        tolerancia_min: log.tolerancia_min ?? data.settings.tolerancia_min,
        tipo_limite: log.tipo_limite
      };
    }
    const s = getEffectiveSchedules(log.data).find((x) => x.id === log.schedule_id);
    if (!s) return null;
    return { ...s, previsto_inicio: s.hora_inicio, previsto_fim: s.hora_fim };
  };
  const pauseDurationMs = (log, upTo = Date.now()) => {
    let total = 0;
    for (const p of log.pausas || []) {
      const end = p.fim != null ? p.fim : upTo;
      if (end > p.inicio) total += end - p.inicio;
    }
    return total;
  };
  const netMs = (log, now = Date.now()) => {
    const end = log.saida_real != null ? log.saida_real : now;
    return Math.max(0, (end - log.entrada_real) - pauseDurationMs(log, end));
  };
  const toleranceOf = (plan) => plan.tolerancia_min ?? data.settings.tolerancia_min;
  const flexibleGraceMs = (plan) => plan.tipo_limite === 'flexivel' ? toleranceOf(plan) * MINUTE : 0;

  function classifyEntrance(entradaReal, plan) {
    const tol = toleranceOf(plan);
    const start = minutesOnDate(toDateKey(entradaReal), plan.previsto_inicio);
    const diffMin = Math.round((entradaReal - start) / MINUTE);
    if (diffMin > tol) return { onTime: false, late: true, diffMin };
    return { onTime: true, late: false, diffMin };
  }

  function computeFinalStatus(log, plan = getLogPlan(log)) {
    if (!plan || log.saida_real == null) return 'em_andamento';
    const tol = toleranceOf(plan);
    const start = minutesOnDate(log.data, plan.previsto_inicio);
    const end = minutesOnDate(log.data, plan.previsto_fim);
    if (log.saida_real > end + flexibleGraceMs(plan)) return 'hora_extra';
    if (log.entrada_real > start + tol * MINUTE) return 'atraso';
    return 'no_horario';
  }

  function evaluateLog(log) {
    const plan = getLogPlan(log);
    if (!plan || log.saida_real == null) return null;
    const tol = toleranceOf(plan);
    const start = minutesOnDate(log.data, plan.previsto_inicio);
    const end = minutesOnDate(log.data, plan.previsto_fim);
    const entryDiff = log.entrada_real - start;
    const exitDiff = log.saida_real - end;
    const grace = flexibleGraceMs(plan);
    const entryOk = entryDiff >= -tol * MINUTE && entryDiff <= tol * MINUTE;
    const exitOk = exitDiff >= -tol * MINUTE && exitDiff <= grace;
    const plannedMs = Math.max(0, end - start);
    const realizedMs = netMs(log);
    return {
      plan, tol, start, end, entryDiff, exitDiff,
      entryOk, exitOk, adherent: entryOk && exitOk,
      overtime: exitDiff > grace, plannedMs, realizedMs,
      balanceMs: realizedMs - plannedMs
    };
  }

  /* -------------------- UI utilitários -------------------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast is-${type}`;
    el.textContent = message;
    $('#toast-container').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3400);
  }
  const openModal = (id) => $(`#${id}`).classList.add('is-open');
  const closeModal = (id) => $(`#${id}`).classList.remove('is-open');
  const isOpen = (id) => $(`#${id}`).classList.contains('is-open');
  const closeAllModals = () => $$('.modal-backdrop').forEach((m) => m.classList.remove('is-open'));

  let confirmCallback = null;
  function askConfirm(title, text, onConfirm, okLabel = 'Confirmar') {
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-ok').textContent = okLabel;
    confirmCallback = onConfirm;
    openModal('modal-confirm');
  }

  function switchTab(tabName) {
    $$('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tabName));
    $$('.tab-panel').forEach((p) => p.classList.toggle('is-active', p.id === `tab-${tabName}`));
    if (tabName === 'espelho') renderEspelho();
    if (tabName === 'banco') renderBanco();
    if (tabName === 'escala') renderEscala();
    if (tabName === 'ponto') renderPonto();
  }

  let audioCtx = null;
  function unlockAudio() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (_) { /* áudio indisponível */ }
  }
  function playSoftAlert() {
    try {
      unlockAudio();
      if (!audioCtx || audioCtx.state !== 'running') return;
      const now = audioCtx.currentTime;
      [0, 0.22].forEach((offset, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = i === 0 ? 660 : 880;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.10, now + offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.32);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.35);
      });
    } catch (_) { /* não bloqueia o uso */ }
  }

  /* -------------------- Estado de interface -------------------- */
  let lastAlertLevel = 'none';
  let overtimePromptShownFor = null;
  let currentDetailsId = null;
  let bancoPeriod = 'semana';
  let formMode = { mode: 'standard', editId: null };
  let renderedDateKey = todayKey();

  function statusBadge(status) {
    const map = {
      no_horario: ['badge-green', 'No horário'],
      atraso: ['badge-yellow', 'Atraso'],
      hora_extra: ['badge-red', 'Hora extra'],
      em_andamento: ['badge-accent', 'Em andamento']
    };
    const [cls, label] = map[status] || ['badge-neutral', status];
    return `<span class="badge ${cls}">${label}</span>`;
  }

  /* -------------------- Tela 1: Bater Ponto -------------------- */
  function renderPonto() {
    const now = Date.now();
    const key = todayKey();
    const active = getActiveLog();
    const plans = getEffectiveSchedules(key);
    const todayLogs = data.time_logs.filter((l) => l.data === key && l.saida_real != null);

    $('#clock-date').textContent = longDateBR(key);
    $('#clock-display').textContent = new Date(now).toLocaleTimeString('pt-BR', { hour12: false });
    $('#header-clock').textContent = new Date(now).toLocaleTimeString('pt-BR', { hour12: false }).slice(0, 5);
    $('#today-date-label').textContent = formatDateBR(key);
    $('#atypical-badge').hidden = !hasAtypical(key);

    // Card do bloco atual / próximo
    let plan = null;
    let cardEyebrow = '';
    let extraNote = '';
    if (active) {
      plan = getLogPlan(active);
      cardEyebrow = 'Bloco em andamento';
    } else {
      const tolDefault = data.settings.tolerancia_min;
      plan = plans.find((s) => {
        const start = minutesOnDate(key, s.hora_inicio);
        const end = minutesOnDate(key, s.hora_fim);
        const tol = s.tolerancia_min ?? tolDefault;
        return now >= start - tol * MINUTE && now <= end;
      }) || null;
      if (plan) {
        cardEyebrow = 'Bloco atual esperado';
        const end = minutesOnDate(key, plan.hora_fim);
        extraNote = `Teto em ${minutesToHM(Math.max(0, (end - now) / MINUTE))} — janela aberta para entrada.`;
      } else {
        plan = plans.find((s) => minutesOnDate(key, s.hora_inicio) > now) || null;
        cardEyebrow = 'Próximo bloco do dia';
        if (plan) {
          const start = minutesOnDate(key, plan.hora_inicio);
          extraNote = `Começa em ${formatDuration(start - now)} (tolerância de ${plan.tolerancia_min ?? tolDefault} min).`;
        }
      }
    }

    const expected = $('#expected-card');
    if (!plan) {
      expected.innerHTML = `
        <div class="expected-top"><span class="eyebrow">Escala de hoje</span></div>
        <div class="expected-area"> Sem mais blocos hoje</div>
        <p class="expected-note">${active ? 'Você está com um ponto aberto de outro dia — encerre-o antes de continuar.' : 'Ajuste sua escala em "Minha Escala" ou registre um Dia Atípico.'}</p>`;
    } else {
      const start = minutesOnDate(key, plan.previsto_inicio || plan.hora_inicio);
      const end = minutesOnDate(key, plan.previsto_fim || plan.hora_fim);
      const tol = plan.tolerancia_min ?? data.settings.tolerancia_min;
      const tipo = plan.tipo_limite === 'flexivel' ? 'Flexível' : 'Rígido';
      expected.innerHTML = `
        <div class="expected-top">
          <span class="eyebrow">${cardEyebrow}</span>
          ${statusBadge(active ? active.status : 'no_horario')}
        </div>
        <div class="expected-area">${escapeHtml(plan.area)}</div>
        <div class="expected-times">${plan.previsto_inicio || plan.hora_inicio} — ${plan.previsto_fim || plan.hora_fim}
          <span class="muted small">(${formatDuration(end - start)})</span></div>
        <div class="expected-meta">
          <span class="meta-chip">Tolerância: ${tol} min</span>
          <span class="meta-chip">Limite ${tipo}</span>
          <span class="meta-chip">Entrada: ${clockOf(start)} ±${tol} min</span>
        </div>
        <p class="expected-note">${active ? `Entrada real: ${clockOf(active.entrada_real)}${active.entrada_real > start + tol * MINUTE ? ' (após a janela)' : ''}. Teto: ${plan.previsto_fim || plan.hora_fim}.` : extraNote}</p>`;
    }

    // Botão principal e estado
    let state = 'Aguardando';
    let stateClass = 'badge-neutral';
    let btnClass = 'btn btn-primary btn-huge';
    let btnLabel = 'Bater Entrada';
    let btnIcon = '▶';
    if (active) {
      const ap = getLogPlan(active);
      const end = ap ? minutesOnDate(active.data, ap.previsto_fim) : Infinity;
      btnLabel = 'Bater Saída';
      btnIcon = '■';
      if (now >= end) {
        state = 'Hora extra'; stateClass = 'badge-red'; btnClass = 'btn btn-state-danger btn-huge';
      } else if (now >= end - WARNING_MIN * MINUTE) {
        state = 'No limite'; stateClass = 'badge-yellow'; btnClass = 'btn btn-state-warning btn-huge';
      } else {
        state = 'Em andamento'; stateClass = 'badge-green'; btnClass = 'btn btn-state-active btn-huge';
      }
    }
    $('#primary-state').textContent = state;
    $('#primary-state').className = `badge ${stateClass}`;
    $('#primary-btn').className = btnClass;
    $('#primary-btn-label').textContent = btnLabel;
    $('#primary-btn-icon').textContent = btnIcon;

    const pause = getActivePause(active);
    const pauseBtn = $('#pause-btn');
    pauseBtn.disabled = !active;
    pauseBtn.className = pause ? 'btn btn-paused btn-pause' : 'btn btn-secondary btn-pause';
    $('#pause-btn-icon').textContent = pause ? '▶' : '⏸';
    $('#pause-btn-label').textContent = pause ? 'Retomar Pausa' : 'Pausa Rápida';

    // Info do ponto ativo
    const info = $('#active-info');
    if (active) {
      const ap = getLogPlan(active);
      const end = ap ? minutesOnDate(active.data, ap.previsto_fim) : null;
      const elapsed = Math.max(0, now - active.entrada_real);
      const pausesTotal = pauseDurationMs(active, now);
      const liquid = netMs(active, now);
      const diffToEnd = end != null ? end - now : null;
      info.hidden = false;
      info.innerHTML = `
        <div class="stat-box"><span>Decorrido</span><strong>${formatDuration(elapsed)}</strong></div>
        <div class="stat-box"><span>Líquido (sem pausas)</span><strong>${formatDuration(liquid)}</strong></div>
        <div class="stat-box"><span>Pausas (${active.pausas.length})</span><strong>${formatDuration(pausesTotal)}</strong></div>
        <div class="stat-box"><span>${diffToEnd != null && diffToEnd < 0 ? 'Hora extra' : 'Para o teto'}</span>
          <strong style="color:${diffToEnd != null && diffToEnd < 0 ? 'var(--red)' : 'inherit'}">${diffToEnd != null ? formatDuration(Math.abs(diffToEnd)) : '—'}</strong></div>
        ${pause ? `<div class="stat-box" style="grid-column:1/-1"><span>Pausa em andamento</span><strong>${escapeHtml(pause.motivo)} · ${formatDuration(now - pause.inicio)}</strong></div>` : ''}
        ${active.hora_extra_autorizada ? '<div class="stat-box" style="grid-column:1/-1"><span>Autorização</span><strong style="color:var(--red)">Hora extra autorizada</strong></div>' : ''}`;
    } else {
      info.hidden = true;
      info.innerHTML = '';
    }

    // Resumo do dia
    const netToday = todayLogs.reduce((sum, l) => sum + netMs(l), 0);
    $('#day-summary').textContent = todayLogs.length
      ? `${todayLogs.length} bloco(s) concluído(s) hoje · ${formatDuration(netToday)} líquidos`
      : 'Nenhum bloco registrado hoje';

    renderTodayList(key, plans, active);
    renderStateBanner(active, now);
  }

  function renderTodayList(key, plans, active) {
    const logs = data.time_logs.filter((l) => l.data === key);
    const rows = [];
    const usedLogIds = new Set();
    for (const s of plans) {
      const match = logs.find((l) => l.schedule_id === s.id && !usedLogIds.has(l.id));
      if (match) usedLogIds.add(match.id);
      let badge;
      let sub = '';
      if (match && match.saida_real == null) {
        badge = statusBadge('em_andamento');
        sub = `Entrada ${clockOf(match.entrada_real)} · ${formatDuration(netMs(match))} líquidos`;
      } else if (match) {
        badge = statusBadge(match.status);
        sub = `${clockOf(match.entrada_real)} – ${clockOf(match.saida_real)} · ${formatDuration(netMs(match))} líquidos${match.nota_parada ? ` · ${match.nota_parada}` : ''}`;
      } else {
        badge = '<span class="badge badge-neutral">Aguardando</span>';
        sub = s.tipo_limite === 'flexivel' ? 'Limite flexível' : 'Limite rígido';
      }
      const isCurrent = active && match && active.id === match.id;
      rows.push(`<div class="today-row ${isCurrent ? 'is-current' : ''} ${match?.saida_real ? 'is-done' : ''}">
        <span class="today-time">${s.hora_inicio}–${s.hora_fim}</span>
        <div style="min-width:0"><div class="today-area">${escapeHtml(s.area)}</div><div class="today-sub" title="${escapeHtml(sub)}">${escapeHtml(sub)}</div></div>
        ${badge}
      </div>`);
    }
    for (const l of logs.filter((x) => !usedLogIds.has(x.id))) {
      const plan = getLogPlan(l);
      const sub = `${clockOf(l.entrada_real)} – ${l.saida_real ? clockOf(l.saida_real) : 'em andamento'}${l.nota_parada ? ` · ${l.nota_parada}` : ''}`;
      rows.push(`<div class="today-row">
        <span class="today-time">${plan ? `${plan.previsto_inicio}–${plan.previsto_fim}` : 'Avulso'}</span>
        <div style="min-width:0"><div class="today-area">${escapeHtml(l.area)}</div><div class="today-sub" title="${escapeHtml(sub)}">${escapeHtml(sub)}</div></div>
        ${statusBadge(l.status)}
      </div>`);
    }
    $('#today-list').innerHTML = rows.length ? rows.join('') : '<div class="empty-state">Sem blocos programados para hoje. Crie blocos em "Minha Escala".</div>';
  }

  function renderStateBanner(active, now) {
    const banner = $('#state-banner');
    if (!active) { banner.hidden = true; return; }
    const plan = getLogPlan(active);
    if (!plan) { banner.hidden = true; return; }
    const end = minutesOnDate(active.data, plan.previsto_fim);
    const remainingMin = Math.ceil((end - now) / MINUTE);
    if (now >= end) {
      banner.hidden = false;
      banner.classList.add('is-danger');
      $('#banner-icon').textContent = '⛔';
      $('#banner-title').textContent = active.hora_extra_autorizada ? 'Hora extra em andamento' : 'Teto do bloco atingido';
      $('#banner-text').textContent = active.hora_extra_autorizada
        ? `Hora extra autorizada após ${plan.previsto_fim}. Encerre assim que concluir o necessário.`
        : `O teto de ${plan.previsto_fim} foi atingido. Encerre agora ou autorize hora extra.`;
    } else if (remainingMin <= WARNING_MIN) {
      banner.hidden = false;
      banner.classList.remove('is-danger');
      $('#banner-icon').textContent = '⚠';
      $('#banner-title').textContent = `Faltam ${Math.max(1, remainingMin)} minuto(s) para o fim do bloco`;
      $('#banner-text').textContent = `Prepare o encerramento de "${plan.area}" até ${plan.previsto_fim} para preservar sua aderência.`;
    } else {
      banner.hidden = true;
    }
  }

  function updateVisualState(active, now) {
    let level = 'none';
    if (active) {
      const plan = getLogPlan(active);
      if (plan) {
        const end = minutesOnDate(active.data, plan.previsto_fim);
        if (now >= end) level = 'danger';
        else if (now >= end - WARNING_MIN * MINUTE) level = 'warning';
      }
    }
    document.body.classList.toggle('state-warning', level === 'warning');
    document.body.classList.toggle('state-danger', level === 'danger');
    if (level === 'danger' && lastAlertLevel !== 'danger') playSoftAlert();
    lastAlertLevel = level;
  }

  function tick() {
    const now = Date.now();
    const key = todayKey();
    if (key !== renderedDateKey) {
      renderedDateKey = key;
      renderAll();
    }
    const active = getActiveLog();
    updateVisualState(active, now);
    renderPonto();

    // Trava de hora extra: modal obrigatório ao passar de hora_fim sem autorização
    if (active && !active.hora_extra_autorizada) {
      const plan = getLogPlan(active);
      if (plan) {
        const end = minutesOnDate(active.data, plan.previsto_fim);
        if (now >= end && overtimePromptShownFor !== active.id &&
            !isOpen('modal-overtime') && !isOpen('modal-shutdown') && !isOpen('modal-confirm')) {
          overtimePromptShownFor = active.id;
          const extra = plan.tipo_limite === 'flexivel'
            ? ` Este bloco é flexível (tolerância de saída de ${toleranceOf(plan)} min); a autorização cobre qualquer tempo além disso.`
            : '';
          $('#overtime-text').textContent = `Você atingiu o teto deste bloco (${plan.previsto_fim}). Deseja realmente iniciar hora extra?${extra}`;
          openModal('modal-overtime');
        }
      }
    }
  }

  /* -------------------- Ações de Ponto -------------------- */
  function startClock() {
    unlockAudio();
    if (getActiveLog()) {
      toast('Já existe um ponto aberto. Encerre-o antes de iniciar outro.', 'warn');
      return;
    }
    const now = Date.now();
    const key = todayKey();
    const s = getEffectiveSchedules(key).find((item) => {
      const start = minutesOnDate(key, item.hora_inicio);
      const end = minutesOnDate(key, item.hora_fim);
      const tol = item.tolerancia_min ?? data.settings.tolerancia_min;
      return now >= start - tol * MINUTE && now <= end;
    });
    const plan = s || null;
    const log = {
      id: uid(),
      data: key,
      schedule_id: plan ? plan.id : '',
      area: plan ? plan.area : 'Avulso',
      entrada_real: now,
      saida_real: null,
      pausas: [],
      status: 'em_andamento',
      hora_extra_autorizada: false,
      nota_parada: '',
      previsto_inicio: plan ? plan.hora_inicio : null,
      previsto_fim: plan ? plan.hora_fim : null,
      tolerancia_min: plan ? (plan.tolerancia_min ?? data.settings.tolerancia_min) : data.settings.tolerancia_min,
      tipo_limite: plan ? plan.tipo_limite : 'rigido'
    };
    data.time_logs.push(log);
    overtimePromptShownFor = null;
    lastAlertLevel = 'none';
    saveData();
    renderAll();
    const entry = plan ? classifyEntrance(now, { ...plan, previsto_inicio: plan.hora_inicio }) : null;
    if (entry && entry.late) toast(`Entrada registrada com ${entry.diffMin} min de atraso.`, 'warn');
    else toast('Entrada registrada. Foco no bloco!', 'success');
  }

  function openShutdown() {
    unlockAudio();
    if (!getActiveLog()) return;
    $('#shutdown-note').value = '';
    $('#shutdown-confirm').disabled = true;
    openModal('modal-shutdown');
    setTimeout(() => $('#shutdown-note').focus(), 50);
  }

  function finalizeLog(note) {
    const log = getActiveLog();
    if (!log) return;
    const now = Date.now();
    // Fecha pause aberta para manter consistência dos dados
    const open = getActivePause(log);
    if (open) open.fim = now;
    log.saida_real = now;
    log.nota_parada = note.trim().slice(0, 160);
    log.status = computeFinalStatus(log);
    overtimePromptShownFor = null;
    lastAlertLevel = 'none';
    saveData();
    closeAllModals();
    renderAll();
    toast(`Saída registrada · ${formatDuration(netMs(log))} líquidos.`, 'success');
  }

  function openPause() {
    const active = getActiveLog();
    if (!active) { toast('Bata a entrada antes de registrar uma pausa.', 'warn'); return; }
    unlockAudio();
    if (getActivePause(active)) {
      const p = getActivePause(active);
      p.fim = Date.now();
      saveData();
      renderPonto();
      toast(`Pausa encerrada (${escapeHtml(p.motivo)}).`, 'success');
      return;
    }
    $('#pause-reason').value = '';
    $('#pause-confirm').disabled = true;
    openModal('modal-pause');
  }

  /* -------------------- Tela 2: Minha Escala -------------------- */
  function listSchedulesHTML(items, mode) {
    if (!items.length) return '<div class="empty-state">Nenhum bloco nesta escala.</div>';
    return items.map((s) => {
      const days = s.dia_semana.length
        ? s.dia_semana.slice().sort((a, b) => a - b).map((d) => DAY_NAMES[d]).join(' ')
        : 'Todos';
      return `<div class="schedule-item">
        <div>
          <div class="schedule-time">${s.hora_inicio} – ${s.hora_fim}</div>
          <div class="schedule-days">${mode === 'standard' ? days : 'Somente hoje'}</div>
        </div>
        <div class="schedule-info">
          <div class="schedule-name">${escapeHtml(s.area)}</div>
          <div class="schedule-tags">
            <span class="tag">${formatDuration(hmToMinutes(s.hora_fim) - hmToMinutes(s.hora_inicio))}</span>
            <span class="tag">Tol. ${s.tolerancia_min} min</span>
            <span class="tag">${s.tipo_limite === 'flexivel' ? 'Flexível' : 'Rígido'}</span>
          </div>
        </div>
        <div class="schedule-actions">
          <button class="btn btn-secondary btn-sm" type="button" data-edit="${s.id}" data-mode="${mode}">Editar</button>
          <button class="btn btn-ghost btn-sm" type="button" data-del="${s.id}" data-mode="${mode}">Excluir</button>
        </div>
      </div>`;
    }).join('');
  }

  function renderEscala() {
    const key = todayKey();
    $('#settings-tolerance').value = data.settings.tolerancia_min;
    const areas = [...new Set([...data.schedules.map((s) => s.area), ...data.time_logs.map((l) => l.area)])].sort();
    $('#area-suggestions').innerHTML = areas.map((a) => `<option value="${escapeHtml(a)}"></option>`).join('');
    $('#schedule-list').innerHTML = listSchedulesHTML(
      data.schedules.slice().sort((a, b) => hmToMinutes(a.hora_inicio) - hmToMinutes(b.hora_inicio)), 'standard');
    $('#atypical-date').textContent = longDateBR(key);
    $('#atypical-toggle').checked = hasAtypical(key);
    $('#atypical-panel').hidden = !hasAtypical(key);
    if (hasAtypical(key)) {
      $('#atypical-status').textContent = `${getEffectiveSchedules(key).length} bloco(s) personalizado(s) para hoje`;
      $('#atypical-list').innerHTML = listSchedulesHTML(getEffectiveSchedules(key), 'atypical');
    }
  }

  function fillScheduleForm(schedule, mode) {
    formMode = { mode, editId: schedule ? schedule.id : null };
    const isAtypical = mode === 'atypical';
    $('#schedule-form-title').textContent = schedule
      ? `Editar bloco ${isAtypical ? 'de hoje' : 'da escala'}`
      : `Novo bloco ${isAtypical ? 'avulso (hoje)' : 'da escala'}`;
    $('#sched-area').value = schedule ? schedule.area : '';
    $('#sched-start').value = schedule ? (schedule.hora_inicio || schedule.previsto_inicio || '') : '';
    $('#sched-end').value = schedule ? (schedule.hora_fim || schedule.previsto_fim || '') : '';
    $('#sched-tolerance').value = schedule ? schedule.tolerancia_min : data.settings.tolerancia_min;
    $('#sched-type').value = schedule ? schedule.tipo_limite : 'rigido';
    $$('#sched-days input').forEach((c) => {
      c.checked = schedule ? schedule.dia_semana.includes(Number(c.value)) : [1, 2, 3, 4, 5].includes(Number(c.value));
    });
    $$('#sched-days input').forEach((c) => { c.disabled = isAtypical; });
    $('#sched-form-error').hidden = true;
    $('#schedule-form').hidden = false;
    $('#schedule-form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    $('#sched-area').focus();
  }
  const closeScheduleForm = () => { $('#schedule-form').hidden = true; };

  function submitScheduleForm(e) {
    e.preventDefault();
    const err = $('#sched-form-error');
    const area = $('#sched-area').value.trim();
    const inicio = $('#sched-start').value;
    const fim = $('#sched-end').value;
    const tol = Number($('#sched-tolerance').value);
    const tipo = $('#sched-type').value;
    const days = $$('#sched-days input:checked').map((c) => Number(c.value));
    const isAtypical = formMode.mode === 'atypical';

    if (!area) { err.textContent = 'Informe a área/atividade.'; err.hidden = false; return; }
    if (!inicio || !fim || hmToMinutes(fim) <= hmToMinutes(inicio)) {
      err.textContent = 'O horário de fim deve ser posterior ao início.'; err.hidden = false; return;
    }
    if (!Number.isFinite(tol) || tol < 0 || tol > 120) {
      err.textContent = 'A tolerância deve ficar entre 0 e 120 minutos.'; err.hidden = false; return;
    }
    if (!isAtypical && !days.length) { err.textContent = 'Selecione ao menos um dia da semana.'; err.hidden = false; return; }

    const payload = {
      area: area.slice(0, 60),
      dia_semana: isAtypical ? [parseDateKey(todayKey()).getDay()] : days,
      hora_inicio: inicio,
      hora_fim: fim,
      tolerancia_min: tol,
      tipo_limite: tipo
    };

    if (isAtypical) {
      const key = todayKey();
      if (!data.atypical_days[key]) data.atypical_days[key] = getEffectiveSchedules(key).map((s) => ({ ...s, dia_semana: [...s.dia_semana] }));
      const list = data.atypical_days[key];
      if (formMode.editId) {
        const idx = list.findIndex((s) => s.id === formMode.editId);
        if (idx >= 0) list[idx] = { ...list[idx], ...payload };
      } else {
        list.push({ id: uid(), ...payload });
      }
    } else {
      if (formMode.editId) {
        const idx = data.schedules.findIndex((s) => s.id === formMode.editId);
        if (idx >= 0) data.schedules[idx] = { ...data.schedules[idx], ...payload };
      } else {
        data.schedules.push({ id: uid(), ...payload });
      }
    }
    saveData();
    closeScheduleForm();
    renderAll();
    toast('Escala atualizada.', 'success');
  }

  function enableAtypical() {
    const key = todayKey();
    if (!data.atypical_days[key]) {
      data.atypical_days[key] = getEffectiveSchedules(key).map((s) => ({ ...s, dia_semana: [...s.dia_semana] }));
      saveData();
    }
    renderAll();
  }
  function disableAtypical() {
    const key = todayKey();
    delete data.atypical_days[key];
    saveData();
    renderAll();
    toast('Escala padrão restaurada para hoje.', 'success');
  }

  /* -------------------- Tela 3: Espelho -------------------- */
  function filteredLogs() {
    const date = $('#filter-date').value;
    const area = $('#filter-area').value;
    return data.time_logs.filter((l) => l.saida_real != null)
      .filter((l) => (!date || l.data === date) && (!area || l.area === area))
      .sort((a, b) => b.entrada_real - a.entrada_real);
  }

  function renderEspelho() {
    const currentArea = $('#filter-area').value;
    const areas = [...new Set([...data.time_logs.map((l) => l.area), ...data.schedules.map((s) => s.area)])].sort();
    $('#filter-area').innerHTML = '<option value="">Todas</option>' +
      areas.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join('');
    $('#filter-area').value = areas.includes(currentArea) ? currentArea : '';

    const logs = filteredLogs();
    $('#logs-count').textContent = `${logs.length} registro(s)`;
    if (!logs.length) {
      $('#logs-body').innerHTML = '<tr><td colspan="7" class="empty-state">Nenhum registro encontrado para os filtros selecionados.</td></tr>';
      return;
    }
    $('#logs-body').innerHTML = logs.map((l) => {
      const ev = evaluateLog(l);
      const planned = ev ? `${ev.plan.previsto_inicio} – ${ev.plan.previsto_fim} <span class="cell-sub">${formatDuration(ev.plannedMs)} planejados</span>`
        : '<span class="muted">Sem escala</span>';
      const pauses = pauseDurationMs(l);
      const realized = `${clockOf(l.entrada_real)} – ${clockOf(l.saida_real)} <span class="cell-sub"><strong>${formatDuration(netMs(l))} líquidos</strong>${pauses > 0 ? ` · ${formatDuration(pauses)} de pausa` : ''}</span>`;
      return `<tr>
        <td class="tabular">${formatDateBR(l.data)}<span class="cell-sub">${DAY_NAMES[parseDateKey(l.data).getDay()]}</span></td>
        <td>${escapeHtml(l.area)}</td>
        <td class="tabular">${planned}</td>
        <td class="tabular">${realized}</td>
        <td class="status-cell">${statusBadge(l.status)}${l.hora_extra_autorizada ? '<span class="cell-sub">Extra autorizada</span>' : ''}</td>
        <td class="cell-note">${l.nota_parada ? escapeHtml(l.nota_parada) : '<span class="muted">—</span>'}</td>
        <td class="actions-cell">
          <button class="btn btn-secondary btn-sm" type="button" data-details="${l.id}">Detalhes</button>
          <button class="btn btn-ghost btn-sm" type="button" data-delete="${l.id}">Excluir</button>
        </td>
      </tr>`;
    }).join('');
  }

  function showDetails(id) {
    const l = data.time_logs.find((x) => x.id === id);
    if (!l) return;
    currentDetailsId = id;
    const ev = evaluateLog(l);
    const pausesHtml = l.pausas.length
      ? l.pausas.map((p) => `<div>• ${escapeHtml(p.motivo)}: ${clockOf(p.inicio)} – ${p.fim ? clockOf(p.fim) : 'em andamento'} (${formatDuration((p.fim ?? Date.now()) - p.inicio)})</div>`).join('')
      : 'Nenhuma pausa';
    $('#details-content').innerHTML = `
      <div class="detail-item"><span>Data / Área</span><strong>${formatDateBR(l.data)} · ${escapeHtml(l.area)}</strong></div>
      <div class="detail-item"><span>Previsto</span><strong>${ev ? `${ev.plan.previsto_inicio} – ${ev.plan.previsto_fim} (${formatDuration(ev.plannedMs)})` : 'Sem escala'}</strong></div>
      <div class="detail-item"><span>Entrada real</span><strong>${formatDateBR(l.data)} ${clockOf(l.entrada_real)}</strong></div>
      <div class="detail-item"><span>Saída real</span><strong>${l.saida_real ? clockOf(l.saida_real) : 'Em andamento'}</strong></div>
      <div class="detail-item"><span>Líquido / Pausas</span><strong>${formatDuration(netMs(l))} / ${formatDuration(pauseDurationMs(l))}</strong></div>
      <div class="detail-item"><span>Status</span><strong>${statusBadge(l.status)} ${l.hora_extra_autorizada ? '<span class="cell-sub">Hora extra autorizada</span>' : ''}</strong></div>
      <div class="detail-item detail-full"><span>Pausas</span><strong style="font-weight:500">${pausesHtml}</strong></div>
      <div class="detail-item detail-full"><span>Nota de parada</span><strong>${l.nota_parada ? escapeHtml(l.nota_parada) : '—'}</strong></div>
      <div class="detail-item detail-full"><span>Janela de tolerância</span><strong>${ev ? `${ev.tol} min · ${ev.plan.tipo_limite === 'flexivel' ? 'Flexível' : 'Rígido'} · Entrada ${ev.entryOk ? 'OK' : 'fora'} · Saída ${ev.exitOk ? 'OK' : 'fora'}` : '—'}</strong></div>`;
    openModal('modal-details');
  }

  /* -------------------- Exportação / Importação -------------------- */
  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  function exportCSV() {
    const rows = filteredLogs();
    if (!rows.length) { toast('Nenhum registro para exportar.', 'warn'); return; }
    const header = ['Data', 'Área', 'Previsto', 'Entrada Real', 'Saída Real', 'Pausas (min)', 'Realizado Líquido', 'Status', 'Hora Extra Autorizada', 'Nota de Parada'];
    const lines = [header.map(csvCell).join(';')];
    for (const l of rows) {
      const ev = evaluateLog(l);
      lines.push([
        formatDateBR(l.data), l.area,
        ev ? `${ev.plan.previsto_inicio}-${ev.plan.previsto_fim}` : '',
        clockOf(l.entrada_real), l.saida_real ? clockOf(l.saida_real) : '',
        Math.round(pauseDurationMs(l) / MINUTE),
        formatDuration(netMs(l)),
        ({ no_horario: 'No horário', atraso: 'Atraso', hora_extra: 'Hora extra', em_andamento: 'Em andamento' })[l.status] || l.status,
        l.hora_extra_autorizada ? 'Sim' : 'Não',
        l.nota_parada
      ].map(csvCell).join(';'));
    }
    downloadFile('\uFEFF' + lines.join('\r\n'), `espelho-ponto-${todayKey()}.csv`, 'text/csv;charset=utf-8');
    toast(`${rows.length} registro(s) exportado(s) em CSV.`, 'success');
  }
  function exportJSON() {
    const payload = { app: 'ponto-eletronico-pessoal', version: 1, exported_at: new Date().toISOString(), data };
    downloadFile(JSON.stringify(payload, null, 2), `backup-ponto-${todayKey()}.json`, 'application/json;charset=utf-8');
    toast('Backup JSON gerado.', 'success');
  }
  function importJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        if (!Array.isArray(candidate.schedules) || !Array.isArray(candidate.time_logs)) {
          throw new Error('Arquivo inválido: faltam "schedules" ou "time_logs".');
        }
        askConfirm('Restaurar backup?', 'Os dados atuais deste navegador serão substituídos pelo backup selecionado.', () => {
          data = normalize(candidate);
          saveData();
          applyTheme();
          overtimePromptShownFor = null;
          lastAlertLevel = 'none';
          renderAll();
          toast('Backup restaurado com sucesso.', 'success');
        }, 'Restaurar');
      } catch (err) {
        toast('Não foi possível restaurar: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  }

  /* -------------------- Tela 4: Banco de Horas -------------------- */
  function getPeriodRange() {
    const now = new Date();
    const today = todayKey();
    if (bancoPeriod === 'semana') {
      const dow = now.getDay();
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((dow + 6) % 7));
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
      return { start: toDateKey(monday), end: toDateKey(sunday), plannedEnd: today };
    }
    if (bancoPeriod === 'mes') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { start: toDateKey(first), end: toDateKey(last), plannedEnd: today };
    }
    const earliestLog = data.time_logs.length ? data.time_logs.map((l) => l.data).sort()[0] : today;
    let start = earliestLog < today ? earliestLog : today;
    // Limite de segurança para não iterar anos de datas
    const maxLookback = new Date(); maxLookback.setDate(maxLookback.getDate() - 730);
    if (start < toDateKey(maxLookback)) start = toDateKey(maxLookback);
    return { start, end: today, plannedEnd: today };
  }
  const eachDate = (startKey, endKey, fn) => {
    let d = parseDateKey(startKey);
    const last = parseDateKey(endKey);
    let guard = 0;
    while (d <= last && guard++ < 800) {
      fn(toDateKey(d));
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
  };

  function renderBanco() {
    const range = getPeriodRange();
    $('#period-range').textContent = `${formatDateBR(range.start)} a ${formatDateBR(range.end)}`;
    const logs = data.time_logs.filter((l) => l.saida_real != null && l.data >= range.start && l.data <= range.end);
    const evaluated = logs.map((l) => ({ log: l, ev: evaluateLog(l) }));

    // Planejado por área, iterando os dias do período até hoje
    const byArea = new Map();
    const ensureArea = (area) => {
      if (!byArea.has(area)) byArea.set(area, { area, plannedMs: 0, realizedMs: 0, count: 0 });
      return byArea.get(area);
    };
    eachDate(range.start, range.plannedEnd, (key) => {
      for (const s of getEffectiveSchedules(key)) {
        ensureArea(s.area).plannedMs += Math.max(0, hmToMinutes(s.hora_fim) - hmToMinutes(s.hora_inicio)) * MINUTE;
      }
    });
    let totalRealized = 0, adherentCount = 0, onTimeEntries = 0, onTimeExits = 0, overtimeCount = 0;
    for (const { log, ev } of evaluated) {
      const row = ensureArea(log.area);
      row.realizedMs += ev ? ev.realizedMs : netMs(log);
      row.count += 1;
      if (ev && ev.adherent) adherentCount += 1;
      if (ev && ev.entryOk) onTimeEntries += 1;
      if (ev && ev.exitOk) onTimeExits += 1;
      if (ev && ev.overtime) overtimeCount += 1;
      totalRealized += ev ? ev.realizedMs : netMs(log);
    }
    const areas = Array.from(byArea.values()).sort((a, b) => b.plannedMs - a.plannedMs || a.area.localeCompare(b.area));
    const totalPlanned = areas.reduce((sum, r) => sum + r.plannedMs, 0);

    const adherence = evaluated.length ? Math.round((adherentCount / evaluated.length) * 100) : null;
    $('#adherence-value').textContent = adherence == null ? '—' : `${adherence}%`;
    $('#adherence-bar').style.width = `${adherence ?? 0}%`;
    $('#adherence-detail').textContent = evaluated.length
      ? `${adherentCount} de ${evaluated.length} bloco(s) iniciados e encerrados na janela · ${onTimeEntries} entradas OK · ${onTimeExits} saídas no limite · ${overtimeCount} extrapolaçã(o/es)`
      : 'Nenhum bloco encerrado neste período.';
    $('#balance-total').textContent = signedDuration(totalRealized - totalPlanned);
    $('#balance-total').className = `metric-value ${totalRealized - totalPlanned > 0 ? 'saldo-positive' : totalRealized - totalPlanned < 0 ? 'saldo-negative' : ''}`;
    $('#metric-counters').innerHTML = `
      <span><strong>${evaluated.length}</strong> blocos</span>
      <span><strong>${formatDuration(totalPlanned)}</strong> planejados</span>
      <span><strong>${formatDuration(totalRealized)}</strong> realizados</span>`;

    $('#balance-table-body').innerHTML = areas.length ? areas.map((r) => {
      const balance = r.realizedMs - r.plannedMs;
      const cls = balance > 0 ? 'saldo-positive' : balance < 0 ? 'saldo-negative' : 'saldo-zero';
      return `<tr>
        <td><strong>${escapeHtml(r.area)}</strong></td>
        <td class="tabular">${formatDuration(r.plannedMs)}</td>
        <td class="tabular">${formatDuration(r.realizedMs)}</td>
        <td class="tabular ${cls}">${signedDuration(balance)}</td>
        <td class="tabular">${r.count}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="5" class="empty-state">Sem dados neste período.</td></tr>';

    const maxMs = Math.max(MINUTE * 60, ...areas.map((r) => Math.max(r.plannedMs, r.realizedMs)));
    $('#chart-container').innerHTML = areas.length ? areas.map((r) => {
      const pPct = (r.plannedMs / maxMs) * 100;
      const rPct = (r.realizedMs / maxMs) * 100;
      return `<div class="chart-row">
        <div class="chart-label" title="${escapeHtml(r.area)}">${escapeHtml(r.area)}</div>
        <div class="chart-bars">
          <div class="chart-bar-line"><div class="chart-track"><div class="chart-fill planned" style="width:${pPct}%"></div></div><span class="chart-value">${formatDuration(r.plannedMs)}</span></div>
          <div class="chart-bar-line"><div class="chart-track"><div class="chart-fill realized ${r.realizedMs > r.plannedMs ? 'over' : ''}" style="width:${rPct}%"></div></div><span class="chart-value">${formatDuration(r.realizedMs)}</span></div>
        </div>
      </div>`;
    }).join('') : '<div class="empty-state">Sem dados para o gráfico.</div>';
  }

  const renderAll = () => { renderPonto(); renderEscala(); renderEspelho(); renderBanco(); };

  /* -------------------- Tema -------------------- */
  function applyTheme() {
    document.documentElement.dataset.theme = data.settings.theme === 'light' ? 'light' : 'dark';
    $('#theme-toggle').textContent = data.settings.theme === 'light' ? '☾' : '☀';
  }

  /* -------------------- Eventos -------------------- */
  $$('.tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('#theme-toggle').addEventListener('click', () => {
    data.settings.theme = data.settings.theme === 'light' ? 'dark' : 'light';
    saveData(); applyTheme();
  });

  // Ponto
  $('#primary-btn').addEventListener('click', () => getActiveLog() ? openShutdown() : startClock());
  $('#pause-btn').addEventListener('click', openPause);
  $('#shutdown-note').addEventListener('input', (e) => { $('#shutdown-confirm').disabled = !e.target.value.trim(); });
  $('#shutdown-note').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && $('#shutdown-note').value.trim()) finalizeLog($('#shutdown-note').value);
  });
  $('#shutdown-confirm').addEventListener('click', () => {
    const note = $('#shutdown-note').value;
    if (!note.trim()) return;
    finalizeLog(note);
  });
  $('#shutdown-cancel').addEventListener('click', () => {
    closeModal('modal-shutdown');
    overtimePromptShownFor = null; // reavalia no próximo tick
  });
  $('#pause-reason').addEventListener('change', (e) => { $('#pause-confirm').disabled = !e.target.value; });
  $('#pause-confirm').addEventListener('click', () => {
    const motivo = $('#pause-reason').value;
    const active = getActiveLog();
    if (!motivo || !active || getActivePause(active)) return;
    active.pausas.push({ inicio: Date.now(), fim: null, motivo });
    saveData(); closeModal('modal-pause'); renderPonto();
    toast('Pausa iniciada.', 'info');
  });
  $('#pause-cancel').addEventListener('click', () => closeModal('modal-pause'));

  // Trava de hora extra
  $('#overtime-end').addEventListener('click', () => { closeModal('modal-overtime'); openShutdown(); });
  $('#overtime-authorize').addEventListener('click', () => {
    const active = getActiveLog();
    if (active) {
      active.hora_extra_autorizada = true;
      saveData();
      toast('Hora extra autorizada. Encerrar não será obrigatório agora.', 'warn');
    }
    closeModal('modal-overtime');
    renderPonto();
  });

  // Escala
  $('#save-settings').addEventListener('click', () => {
    const tol = Number($('#settings-tolerance').value);
    if (!Number.isFinite(tol) || tol < 0 || tol > 120) { toast('Tolerância inválida (0 a 120 min).', 'error'); return; }
    data.settings.tolerancia_min = tol;
    if ($('#apply-tolerance-all').checked) data.schedules.forEach((s) => { s.tolerancia_min = tol; });
    saveData(); renderAll(); toast('Configurações salvas.', 'success');
  });
  $('#open-schedule-form').addEventListener('click', () => fillScheduleForm(null, 'standard'));
  $('#schedule-form-close').addEventListener('click', closeScheduleForm);
  $('#sched-cancel').addEventListener('click', closeScheduleForm);
  $('#schedule-form').addEventListener('submit', submitScheduleForm);

  $('#atypical-toggle').addEventListener('change', (e) => {
    if (e.target.checked) enableAtypical();
    else askConfirm('Desativar Dia Atípico?', 'Os horários de hoje voltarão a seguir a escala padrão.', disableAtypical, 'Restaurar');
  });
  $('#atypical-add-btn').addEventListener('click', () => fillScheduleForm(null, 'atypical'));
  $('#atypical-reset').addEventListener('click', () => askConfirm('Restaurar escala padrão?', 'Os ajustes de hoje serão descartados.', disableAtypical, 'Restaurar'));

  $('#schedule-list').addEventListener('click', (e) => handleScheduleListClick(e, 'standard'));
  $('#atypical-list').addEventListener('click', (e) => handleScheduleListClick(e, 'atypical'));
  function handleScheduleListClick(e, mode) {
    const editId = e.target.dataset.edit;
    const delId = e.target.dataset.del;
    if (editId) {
      const list = mode === 'atypical' ? getEffectiveSchedules(todayKey()) : data.schedules;
      const s = list.find((x) => x.id === editId);
      if (s) fillScheduleForm(s, mode);
    } else if (delId) {
      askConfirm('Excluir bloco?', 'Esta ação não apaga os registros de ponto já feitos.', () => {
        if (mode === 'atypical') {
          const key = todayKey();
          if (!data.atypical_days[key]) data.atypical_days[key] = getEffectiveSchedules(key);
          data.atypical_days[key] = data.atypical_days[key].filter((x) => x.id !== delId);
        } else {
          data.schedules = data.schedules.filter((x) => x.id !== delId);
        }
        saveData(); renderAll(); toast('Bloco excluído.', 'success');
      }, 'Excluir');
    }
  }

  // Espelho
  $('#filter-date').addEventListener('change', renderEspelho);
  $('#filter-area').addEventListener('change', renderEspelho);
  $('#clear-filters').addEventListener('click', () => { $('#filter-date').value = ''; $('#filter-area').value = ''; renderEspelho(); });
  $('#logs-body').addEventListener('click', (e) => {
    const details = e.target.dataset.details;
    const del = e.target.dataset.delete;
    if (details) showDetails(details);
    if (del) askConfirm('Excluir registro?', 'O registro será removido do espelho e do banco de horas.', () => {
      data.time_logs = data.time_logs.filter((x) => x.id !== del);
      saveData(); renderAll(); toast('Registro excluído.', 'success');
    }, 'Excluir');
  });
  $('#details-close').addEventListener('click', () => closeModal('modal-details'));
  $('#details-ok').addEventListener('click', () => closeModal('modal-details'));
  $('#details-delete').addEventListener('click', () => {
    const id = currentDetailsId;
    closeModal('modal-details');
    askConfirm('Excluir registro?', 'O registro será removido do espelho e do banco de horas.', () => {
      data.time_logs = data.time_logs.filter((x) => x.id !== id);
      saveData(); renderAll(); toast('Registro excluído.', 'success');
    }, 'Excluir');
  });
  $('#export-csv').addEventListener('click', exportCSV);
  $('#export-json').addEventListener('click', exportJSON);
  $('#import-json').addEventListener('click', () => $('#import-input').click());
  $('#import-input').addEventListener('change', (e) => {
    importJSON(e.target.files[0]);
    e.target.value = '';
  });

  // Banco
  $('#period-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-period]');
    if (!btn) return;
    bancoPeriod = btn.dataset.period;
    $$('#period-toggle .seg').forEach((s) => s.classList.toggle('is-active', s === btn));
    renderBanco();
  });

  // Confirmação genérica
  $('#confirm-cancel').addEventListener('click', () => { closeModal('modal-confirm'); confirmCallback = null; });
  $('#confirm-ok').addEventListener('click', () => {
    const cb = confirmCallback;
    confirmCallback = null;
    closeModal('modal-confirm');
    if (cb) cb();
  });

  // Fechar modais por backdrop / Escape (exceto trava obrigatória de hora extra)
  $$('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target !== backdrop) return;
      if (backdrop.id === 'modal-overtime') return;
      backdrop.classList.remove('is-open');
      if (backdrop.id === 'modal-shutdown') overtimePromptShownFor = null;
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    ['modal-details', 'modal-confirm', 'modal-pause', 'modal-shutdown'].forEach((id) => {
      if (isOpen(id)) {
        closeModal(id);
        if (id === 'modal-shutdown') overtimePromptShownFor = null;
      }
    });
  });

  /* -------------------- Init -------------------- */
  // Desbloqueia Web Audio API na primeira interação do usuário
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  if (needsSeedSave) saveData();
  applyTheme();
  renderAll();
  tick();
  setInterval(tick, 1000);
})();
