const GUEST_KEY = 'ponto_settings_guest';

export function loadSettings(userId) {
  const fallback = { tolerancia_min: 10, theme: 'dark' };
  try {
    const raw = localStorage.getItem(userId ? `ponto_settings_${userId}` : GUEST_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function saveSettings(userId, patch) {
  const next = { ...loadSettings(userId), ...patch };
  try {
    localStorage.setItem(userId ? `ponto_settings_${userId}` : GUEST_KEY, JSON.stringify(next));
    localStorage.setItem('ponto_theme', next.theme);
  } catch {
    // localStorage indisponível
  }
  return next;
}
