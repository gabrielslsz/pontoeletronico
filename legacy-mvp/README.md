# Ponto Eletrônico Pessoal (MVP Local)

Aplicação web responsiva de controle de ponto para disciplina, gestão de energia e respeito a limites de tempo. **Sem build, sem servidor e sem dependências externas**: abra `index.html` no navegador.

## Como usar

1. Abra `index.html` (Chrome, Firefox, Edge ou Safari).
2. Na primeira visita, a escala de exemplo é criada automaticamente (todos os dias, editável em **Minha Escala**).
3. Use **Bater Ponto** para entrar, pausar e sair; **Minha Escala** para ajustar blocos e dia atípico; **Espelho** para histórico/backup; **Banco de Horas** para aderência e saldos.

## Regras implementadas

- **Sem sobreposição:** só existe um ponto aberto por vez; é obrigatório encerrar antes de iniciar outro.
- **Tolerância:** entrada entre `início − tolerância` e `início + tolerância` → `no_horario`; depois disso → `atraso`.
- **Alerta de fim:** 5 min antes do teto, destaque amarelo e aviso; ao atingir `hora_fim`, destaque vermelho + aviso sonoro suave (Web Audio API).
- **Trava de hora extra:** modal obrigatório com *Encerrar Agora* ou *Autorizar Hora Extra*.
- **Shutdown Ritual:** campo obrigatório *"Onde parei e qual o próximo passo?"* antes de finalizar.
- **Pausa rápida:** motivo obrigatório; tempo pausado é descontado do realizado líquido.
- **Dia Atípico:** altera apenas os horários de hoje, preservando a escala padrão.
- **Aderência à Escala:** % de blocos com entrada e saída dentro da janela planejada (rígido: saída até `hora_fim`; flexível: até `hora_fim + tolerância`), valorizando o respeito ao limite.

## Armazenamento e backup

Tudo é salvo no `localStorage` do navegador (`ponto_eletronico_v1`). Em **Espelho de Ponto** você pode exportar CSV do histórico e fazer backup/restauração em JSON.

## Arquivos

- `index.html` — estrutura das 4 telas e modais
- `styles.css` — tema escuro padrão (com alternância para claro) e layout responsivo
- `app.js` — persistência, regras de negócio, relógio, áudio, relatórios e importação/exportação
