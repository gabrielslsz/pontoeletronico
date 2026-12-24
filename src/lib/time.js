export const MINUTE = 60000;
export const DAY_MS = 86400000;
export const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const PAUSE_REASONS = ['Água/Banheiro', 'Descanso de tela', 'Imprevisto', 'Outro'];
export const WARNING_MIN = 5;

export const pad = (n) => String(n).padStart(2, '0');
export const hmToMinutes = (hm) => {
  const [h, m] = String(hm || '00:00').slice(0, 5).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
export const minutesToHM = (total) => {
  const m = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
export const toDateKey = (input) => {
  const d = input instanceof Date ? input : new Date(input);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const parseDateKey = (key) => {
  const [y, m, d] = String(key).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayKey = () => toDateKey(new Date());
export const minutesOnDate = (dateKey, hm) => parseDateKey(dateKey).getTime() + hmToMinutes(hm) * MINUTE;
export const formatDuration = (ms) => {
  const total = Math.max(0, Math.round(ms / MINUTE));
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
};
export const signedDuration = (ms) => {
  const total = Math.round(ms / MINUTE);
  const sign = total < 0 ? '-' : '+';
  const abs = Math.abs(total);
  return `${sign}${Math.floor(abs / 60)}:${pad(abs % 60)}`;
};
export const clockOf = (ts) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const formatDateBR = (dateKey) => {
  const d = parseDateKey(dateKey);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const longDateBR = (dateKey) =>
  parseDateKey(dateKey).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

export function eachDate(startKey, endKey, fn) {
  let d = parseDateKey(startKey);
  const last = parseDateKey(endKey);
  let guard = 0;
  while (d <= last && guard++ < 800) {
    fn(toDateKey(d));
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
