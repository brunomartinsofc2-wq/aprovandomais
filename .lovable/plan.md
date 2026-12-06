# Plano de ação — correções e melhorias do APROVA

Escopo definido pelo questionário: alunos reais (só adultos), dados continuam no navegador nesta rodada (nuvem depois), parte social essencial com moderação, opcionais escolhidos: ligas semanais e alertas do Pomodoro.

## Obrigatório nesta rodada

### Privacidade e social
1. Perfil privado não aparece em "Quem seguir" nem na busca; listas de seguidores bloqueadas.
2. Perfil "só seguidores": seguir vira pedido que o dono aprova ou recusa (com notificação).
3. Moderação: denunciar publicação, comentário, dúvida ou perfil; bloquear (some dos dois lados e impede seguir/comentar); silenciar (some do seu feed).
4. Registros novos privados por padrão.
5. Curtir/descurtir não repete notificação.

### Tempo, XP e ranking
6. Cronômetro pausa ao sair da conta e ao detectar suspensão (mais de ~2 min sem sinal).
7. Minutos do registro limitados ao tempo medido (+ margem pequena); registro manual marcado como tal e com XP reduzido.
8. Antifraude: limite diário de XP por tipo de ação; XP removido ao excluir registro.
9. Sessão que cruza a meia-noite dividida entre os dois dias.

### Dados e telas
10. Dados corrompidos: guardar cópia e avisar, sem sobrescrever em silêncio; ações desfeitas na tela se a gravação falhar.
11. Excluir conta limpa respostas, curtidas e salvamentos órfãos; dúvida volta a "aberta" se a solução sumir.
12. Busca no celular (lupa no topo).
13. Correções de tela: "Voltar" real, rótulo certo em "Total estudado", destaque de meta cumprida, "Compartilhar" sem inflar contador.
14. Página de política de privacidade e termos (exigida no cadastro), com confirmação de 18+.
15. Acessibilidade: contraste do texto pequeno, foco preso no modal, anúncio de troca de página, gráficos por teclado, revisão do tema escuro.

## Opcionais escolhidos
16. Ligas semanais: grupos por nível, ranking pela evolução da semana, promoção/rebaixamento.
17. Alertas do Pomodoro: notificação do navegador e título piscando na troca de fase (com permissão do usuário).

## Próxima etapa (fora desta rodada)
- Contas e dados na nuvem, recuperação de senha por e-mail, fotos em armazenamento de arquivos, regras checadas no servidor. Até lá, a recuperação de senha segue em modo demonstração, que é a maior brecha restante.

## Fora do escopo por enquanto
Onboarding, insights, app offline, simulados/conteúdo ENEM, LaTeX/PDF, feed paginado, notificações agrupadas, nova identidade visual.

## Detalhes técnicos
- Alterações em `src/aprova/core.ts`, `store.tsx`, `types.ts` (novos: pedidos de seguir, bloqueios, silenciados, denúncias, liga), páginas em `src/aprova/pages/` e `aprova.css`.
- Senha: PBKDF2 sobe para 600 mil iterações, com migração no próximo login.
- Cada regra nova (privacidade, pedidos, bloqueio, limites de XP, divisão à meia-noite, limite de minutos, ligas) ganha teste em `src/test/aprova-core.test.ts`.
- Verificação final no navegador: perfis privados, bloqueio, cronômetro, ranking de ligas e celular.
