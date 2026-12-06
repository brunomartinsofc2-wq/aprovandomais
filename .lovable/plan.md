# Plano de ação — correções e melhorias do APROVA

Baseado na revisão enviada (12 erros + 20 ideias). Classificação inicial, a ser ajustada pelas respostas do questionário.

## Etapa 1 — Necessário (corrigir já, sem mudar a estrutura do app)
1. Perfil privado: esconder nome/bio em "Quem seguir" e na busca; bloquear listas de seguidores.
2. "Só seguidores": seguir vira pedido que o dono aprova ou recusa.
3. Cronômetro: pausar ao sair da conta e ao detectar suspensão (mais de ~2 min sem sinal).
4. Tempo do registro limitado ao tempo medido (pequena margem); estudo manual marcado como tal e com XP reduzido.
5. Curtir/descurtir não gera notificação repetida.
6. Proteção de dados: não sobrescrever dados corrompidos sem aviso (guardar cópia e avisar); curtir, comentar e seguir desfazem na tela se a gravação falhar.
7. Busca no celular: botão de lupa no topo abrindo a pesquisa.
8. Excluir conta: limpar respostas, curtidas e salvamentos órfãos; dúvida volta a "aberta" se a solução sumir.
9. Sessão que cruza a meia-noite dividida entre os dois dias.
10. Telas enganosas: botão "Voltar" real, rótulo correto em "Total estudado", destaque visual de meta cumprida, "Compartilhar" sem inflar contador.
11. Acessibilidade básica: contraste do texto pequeno, foco preso no modal, anúncio de troca de página, gráficos usáveis por teclado, revisão do tema escuro.

## Etapa 2 — Necessário se o app for para alunos reais (depende do questionário)
- Contas e dados na nuvem (Lovable Cloud): login real, e-mail verificado, recuperação de senha por e-mail, regras de privacidade checadas no servidor, fotos em armazenamento de arquivos.
- Menores de idade/LGPD: idade no cadastro, consentimento do responsável, registros novos privados por padrão, página de política de privacidade.
- Moderação: denunciar, bloquear, silenciar.
- Antifraude do ranking: limite diário de XP por ação, XP removido ao excluir registro.

## Etapa 3 — Opcional (melhorias de produto)
- Onboarding guiado para novos alunos.
- Ligas semanais no ranking.
- Insights no painel e seletor de período global.
- Alertas de fim de ciclo do Pomodoro (notificação do navegador).
- App instalável com cronômetro offline.
- Feed paginado e notificações agrupadas.
- Fórmulas (LaTeX) e imagens nas respostas; PDF na biblioteca.
- Conteúdo ENEM: simulados com nota estimada, caderno de erros, revisão espaçada, redação.
- Identidade visual própria e comemorações de conquista.

## Questionário (respostas definem o escopo final)
1. O app será usado por alunos reais ou continua como demonstração?
2. Quer contas e dados na nuvem (acesso em vários aparelhos)?
3. O público inclui menores de 18 anos?
4. A parte social (feed, seguir, comentar) é essencial?
5. Quais melhorias opcionais entram nesta rodada?

## Detalhes técnicos
- Etapa 1 altera apenas `src/aprova/core.ts`, `store.tsx`, páginas em `src/aprova/pages/` e `aprova.css`; cada regra nova ganha teste em `src/test/aprova-core.test.ts`.
- Etapa 2 com nuvem: ativar Lovable Cloud, criar tabelas (perfis, registros, seguidores com status de pedido, dúvidas, materiais, notificações, XP) com regras de acesso por linha, migrar o login para contas reais e mover fotos para armazenamento de arquivos. Os dados de demonstração viram dados iniciais.
- Itens 5 e 18 da revisão (gravação eficiente, PBKDF2) deixam de existir com a nuvem; sem nuvem, aumentar iterações para 600 mil.
