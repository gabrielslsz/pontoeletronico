import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.warn(
    'Variáveis VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY não configuradas. ' +
    'Copie .env.example para .env.local e preencha com os dados do seu projeto.'
  );
}

// Placeholders apenas para evitar crash no import quando as variáveis não estão
// configuradas: o app exibe uma mensagem clara em vez de uma tela em branco.
export const supabase = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'sb_publishable_placeholder',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export const isSupabaseConfigured = Boolean(url && anonKey);

export function authErrorMessage(error) {
  const msg = String(error?.message || error || 'Erro desconhecido');
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar.';
  if (/user already registered/i.test(msg)) return 'Este e-mail já possui conta. Faça login.';
  if (/password should be at least/i.test(msg)) return 'A senha deve ter ao menos 6 caracteres.';
  if (/relation .* does not exist|schema .* not exist/i.test(msg)) {
    return 'Tabelas não encontradas. Execute o arquivo schema.sql no SQL Editor do Supabase.';
  }
  if (/row-level security|permission denied/i.test(msg)) {
    return 'Acesso negado pelo RLS. Verifique as policies do schema.sql.';
  }
  if (/unique constraint|duplicate key/i.test(msg)) {
    if (/time_logs_one_active_per_user/i.test(msg)) return 'Já existe um ponto aberto. Encerre-o antes de começar outro.';
    return 'Registro duplicado. Atualize a tela e tente novamente.';
  }
  if (/failed to fetch|networkerror|offline/i.test(msg)) {
    return 'Sem conexão com o Supabase. Verifique sua internet.';
  }
  return msg;
}
