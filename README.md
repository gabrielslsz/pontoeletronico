# Ponto Eletrônico Pessoal — Supabase + Vercel

Aplicação web responsiva (React + Vite + Tailwind CSS) de ponto eletrônico pessoal, com autenticação e persistência no **Supabase (PostgreSQL + RLS)**, pronta para deploy na **Vercel**. Dark mode por padrão.

## 1. Preparar o Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor → New query**.
2. Cole todo o conteúdo de [`schema.sql`](./schema.sql) e clique em **Run**.
   - Cria `schedules`, `time_logs` e `atypical_days`, com **RLS habilitado** (`auth.uid() = user_id`).
   - Cria o índice único parcial `time_logs_one_active_per_user`, que impede dois pontos abertos simultaneamente também no banco.
3. Em **Authentication → Providers → Email**, mantenha e-mail/senha habilitado (desative *Confirm email* se quiser entrar imediatamente após o cadastro).
4. Copie **Project URL** e a nova **Publishable key** (`sb_publishable_...`) em **Project Settings → API**.

> A chave publishable é pública e segura no front-end **por causa do RLS**. Nunca use `service_role` no navegador.

## 2. Rodar localmente

```bash
cp .env.example .env.local
# preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

Acesse `http://localhost:5173`, crie sua conta e entre. Na primeira conta vazia, o app insere automaticamente a escala de exemplo:

| Horário | Área | Limite |
|---|---|---|
| 08:00 – 09:30 | Estudos — Bloco 1 | Rígido |
| 09:45 – 11:15 | Estudos — Bloco 2 | Rígido |
| 14:00 – 15:30 | Projetos Dev / Código | Rígido |
| 15:45 – 16:45 | Trabalho / Aulas | Flexível |
| 17:00 – 18:00 | Treino | Flexível |

## 3. Deploy na Vercel

1. Faça push deste repositório para o GitHub.
2. Na Vercel: **Add New → Project → Import** o repositório (framework **Vite** detectado automaticamente; `vercel.json` já garante rewrites SPA).
3. Em **Environment Variables**, adicione:
   - `VITE_SUPABASE_URL` = URL do projeto
   - `VITE_SUPABASE_ANON_KEY` = chave `sb_publishable_...`
4. Clique em **Deploy**.

## Regras de negócio

- **Sem sobreposição:** apenas um ponto aberto por usuário (validação no app + constraint no PostgreSQL).
- **Tolerância:** entrada em `[início − tolerância, início + tolerância]` → `no_horario`; depois → `atraso`.
- **Alerta de fim:** 5 min antes do teto, destaque amarelo + aviso; no minuto zero, destaque vermelho + som suave via Web Audio API.
- **Trava de hora extra:** modal obrigatório *"Você atingiu o teto deste bloco. Deseja realmente iniciar hora extra?"* com *Encerrar Agora* ou *Autorizar Hora Extra*.
- **Shutdown Ritual:** campo obrigatório *"Onde parei e qual o próximo passo?"* antes de salvar a saída.
- **Pausa Rápida:** motivo obrigatório; tempo pausado é descontado do realizado líquido.
- **Modo Dia Atípico:** sobrescreve os horários apenas da data de hoje (`atypical_days`), sem alterar a escala padrão.
- **Aderência à Escala (%):** blocos com entrada e saída dentro da janela planejada (rígido: até `hora_fim`; flexível: até `hora_fim + tolerância`).
- **Offline:** último snapshot fica em cache local para consulta; alterações exigem conexão com o Supabase.

## Estrutura

- `schema.sql` — tabelas, índices, trigger de `updated_at` e policies de RLS
- `src/lib/` — cliente Supabase, helpers de tempo, regras de negócio, áudio e configurações
- `src/hooks/useAppData.js` — carregamento, cache local e mutações no Supabase
- `src/components/` — tela de login, header, 4 abas e modais
- `legacy-mvp/` — versão inicial local (HTML/CSS/JS puro), mantida apenas como referência
