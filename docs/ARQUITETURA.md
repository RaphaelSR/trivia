# Arquitetura

## Stack
- React 19
- TypeScript strict
- Vite
- Tailwind CSS
- React Router
- Jest + Testing Library, Playwright

## Documentacao oficial
- `docs/README.md`: indice geral da documentacao do projeto.
- `docs/FUNCIONALIDADES.md`: mapa funcional do que esta ativo, interno e planejado.
- `docs/SETORES.md`: mapa enxuto das responsabilidades e regras de cada setor do produto.
- `docs/online/`: arquitetura, segurança e operação da conta e dos recursos conectados (nome legado do diretório).
- A raiz do repositorio pode ser aberta como vault no Obsidian. `.obsidian/` e `docs/obsidian/` continuam locais; conhecimento duravel deve ser migrado para os documentos oficiais antes de entrar no Git.

## Mapa atual
- `src/app`: bootstrap, providers e rotas.
- `src/modules/trivia`: provider/contexto legado do jogo.
- `src/modules/control`: preparação e jogo, do ponto de vista do anfitrião.
- `src/components/ui`: mistura componentes genéricos e específicos de domínio.
- `src/shared`: nova base para contratos, storage, utilitários e componentes reutilizáveis.
- `src/modules/game`: nova casa para domínio puro, infraestrutura e hooks de aplicação.
- `src/shared/i18n`: bootstrap, tipagem e catálogos de texto da interface.

## Hotspots reais
- `src/modules/trivia/providers/TriviaSessionProvider.tsx`: provider legado com inicialização, turnos, scoring e mutações do board.
- `src/hooks/useOfflineSession.ts`: persistência local acoplada à UI.

## Diretrizes
- Regra de negócio vai para `src/modules/game/domain`.
- Acesso a browser storage vai para `src/shared/services/storage.service.ts`.
- Persistência por modo vai para repositories em `src/modules/game/infrastructure`.
- Hooks de composição do jogo vão para `src/modules/game/application`.
- Componentes genéricos ficam em `src/shared/components`; componentes de fluxo ficam nos módulos.

## Tela do jogo
- `ControlDashboard.tsx` só compõe a tela. Cada responsabilidade tem um hook em `src/modules/control/hooks`: `useGameStart` (abrir, perguntar ou preparar), `useGameSync` (salvamento, conta e conflito), `useGameSwitching` (trocar de partida), `useGamePlay` (carta, pontos, desfazer), `useTeamManagement`, `useQuestionLibrary` e `useVersionHistory`.
- `DialogId`, em `control.types.ts`, lista as janelas. Só uma abre por vez, e cada uma é carregada quando é usada.
- `src/modules/game/domain/undo.ts` calcula o estado anterior a partir do registro de jogadas. A tela fornece os candidatos: estados desta visita e pontos de retorno.
- `Modal`, `Button` e `button-classes` são a base das telas. As cores vêm de `src/shared/theme/interface-tokens.ts`, que deriva de cada tema um conjunto com contraste garantido, exposto no Tailwind como `ground`, `panel`, `raised`, `line`, `ink`, `soft`, `accent`, `good`, `bad` e `warn`. Componentes não usam cor fixa.

## Motor de turnos
- `src/modules/game/domain/turn-order.ts` concentra a ordem do trivia, preview e avanço do cursor da sessão.
- `src/modules/game/domain/mimica-turn-order.ts` deriva a ordem da mímica reutilizando a alternância balanceada, mas sem depender do total de perguntas.
- `src/modules/game/domain/team-draw.ts` define o gate de pré-jogo e a distribuição aleatória balanceada; ele não altera sessão, pontuação ou cursor.
- A composição de times e participantes é compartilhada; os cursores de trivia e mímica são independentes.
- `rebuildSessionTurnState` preserva o prefixo já jogado e reconcilia somente o futuro quando o elenco muda ou o host reorganiza a ordem.
- O preview operacional deve consumir `session.turnSequence`; estimativas só são usadas antes de existir uma sequência real.

## Estilo de partida e capacidade conectada

- A interface apresenta `Demo` e `Partida completa`.
- `GameMode` continua com `demo | offline | online` para compatibilidade de URLs, repositórios e sessões persistidas.
- A disponibilidade de recursos de conta é derivada separadamente: usuário autenticado + Supabase configurado + partida não demo.
- Portanto, o valor interno `offline` não significa “sem internet”; uma partida completa autenticada sincroniza e usa recursos de identidade normalmente.
- `demo` é a única fronteira rígida: não salva, não sincroniza e não chama serviços de claim/avatar.

## Conta e Supabase
- O jogo é local-first; `useCloudSync` replica snapshots no Supabase e preserva mudanças pendentes em falhas.
- Histórico normalizado e claims passam por serviços em `src/modules/auth/services` e Database Functions transacionais.
- Conta, claim e avatar ficam fora de `TriviaSession` e do domínio de pontuação/turnos.
- Partidas ao vivo finalizam por uma RPC aditiva idempotente; importações e RPCs históricas mantêm seus contratos.
- `game_raw_snapshots` preserva o estado lossless das partidas finalizadas exclusivamente para o host. A leitura para reabertura usa `get_game_snapshot`: host recebe o original, participantes vinculados recebem uma projeção sem contatos. O domínio gera um novo ID e persiste a cópia pelo repositório normal, sem atualizar nem reativar o histórico original.
- QR é gerado localmente por `src/shared/components/LocalQrCode.tsx`.
- Avatares passam por `src/modules/auth/services/profile-avatar.service.ts`: a pessoa ajusta enquadramento e zoom no navegador; o canvas gera WebP 512×512 com alvo de 350 KB e limite rígido de 1 MB. O Storage guarda somente `uid/uuid.webp` — nunca base64 no banco — e RPCs retornam identidade apenas para sessões/jogos compartilhados.
- A UI usa `ParticipantAvatar` com fallback local por iniciais; somente `demo` não aciona serviços de identidade. Partidas completas deslogadas também permanecem totalmente locais.
- `useMyProfileIdentity` projeta a identidade da própria conta no menu do jogo e na tela inicial. Upload e remoção notificam esses consumidores pela callback do `AuthPanel`, sem copiar avatar para `TriviaSession`.
- Detalhes: [`docs/online/ARQUITETURA-ONLINE.md`](./online/ARQUITETURA-ONLINE.md).

## Controle pelo celular
- Fica em `src/modules/remote`. `/remote#<código>` é a tela do celular; o código vai no fragmento para não chegar ao servidor nem à análise de acessos.
- `infrastructure/remote-link.ts` usa o Broadcast público do Supabase Realtime com uma conexão anônima própria. Nada é gravado, e não há tabela, migration nem login. Em desenvolvimento sem Supabase, usa `BroadcastChannel` entre abas.
- `domain/protocol.ts` define e valida as mensagens: retrato do notebook para o celular, pedidos do celular para o notebook, cada pedido com ID e confirmação. O retrato tem uma versão que muda a cada mudança na tela; o pedido leva a versão que a pessoa via e só vale se ela ainda for a atual. Cada pedido redesenha a tela antes do próximo (`flushSync`), e uma trava do navegador (`navigator.locks`) deixa uma aba só atender cada sala.
- `application/stage.ts` é por onde a pergunta, o relógio e a mímica abertos publicam o que o celular vê e aciona. `hooks/useRemoteHosting.ts` traduz os pedidos para as mesmas funções usadas pelo mouse.
- O celular dá sinal a cada 4 segundos e refaz a conexão ao voltar para a tela.
- `/remote` sem código é a entrada do app instalado (`RemoteConnect`): lê o QR com `jsqr`, carregado só nessa hora, ou aceita o link colado. Apenas o código de 40 caracteres é aproveitado; o endereço lido nunca é aberto. O último código fica em `trivia-last-remote-room` e some quando o notebook desliga o controle.

## Turma no celular
- Fica em `src/modules/audience`. `/turma#<código>` usa a mesma conexão do controle (`openRemoteLink`) em outra sala: a separação entre os dois códigos é o que impede a turma de pontuar ou ver a resposta.
- `domain/audience-state.ts` monta o retrato campo a campo, só com o que já está na TV. `domain/audience-protocol.ts` valida tudo que entra.
- As avaliações ficam em `TriviaSession.ratings`; a nota é calculada em `src/modules/game/domain/question-ratings.ts`.
- Cada mensagem chega a todos da sala, então o sinal de presença é de 30 em 30 segundos e a sala aceita até 100 aparelhos.

## App instalável
- `public/manifest.webmanifest` e `public/icons` descrevem o app; `node scripts/make-app-icons.mjs` refaz ícones e imagens de apresentação.
- `pwa/plugin.ts` gera `sw.js` em cada build com a lista exata de arquivos. Programa, estilos e fontes latinas são guardados de uma vez; cenários e sons, conforme aparecem. Vídeos ficam de fora. Em desenvolvimento não há service worker.
- A página guardada e o programa são sempre da mesma versão. Uma versão nova é baixada em segundo plano e assume na próxima vez que o jogo abrir sem outra janela aberta, nunca no meio da partida.
- `install.service.ts` guarda o convite de instalação do navegador e diz quais instruções mostrar quando não há convite.
- `viewport-fit=cover` liga as margens `env(safe-area-inset-*)`. Toda tela encostada na borda precisa delas: em cima (barra de status), embaixo (barra de navegação do Android e traço do iPhone) e dos lados (`safe-x`, celular deitado). `applyTheme` pinta a barra de status com o fundo do tema. As telas do controle usam `RemoteFrame`, que é `fixed`: sem isso o iPhone desfoca o que fica perto da barra de status.
- `useBackButton` faz o voltar do Android fechar a janela aberta (`CloseWatcher`); toda janela que usa `useDialogBehavior` já tem isso.

## Temas e cenários

- `THEME_OPTIONS` é o catálogo canônico e define a ordem e os grupos do `ThemePicker`. `themeTokens.ts` guarda as cores de cada tema.
- Cada tema tem uma cena em `src/shared/theme/living/scenes/<id>.ts`, registrada em `living/registry.ts` e importada sob demanda. Até ela chegar, aparece o `--theme-backdrop`.
- `ThemeBackground` monta o cenário atrás da tela: uma câmera em CSS que balança devagar levando a pintura (nos 13 temas com arte em AVIF/WebP) e o canvas juntos. Não há asset externo nem dependência nova.
- `living/engine.ts` chama `update(delta)` com passo variável de até 1/30 s e desenha na taxa da tela, sem passar de um quadro a cada 10 ms. Se a animação engasga, reduz a resolução; se isso não ajudar, volta atrás e para de tentar. Pausa com `document.hidden` e desenha um quadro parado em movimento reduzido.
- `living/scene-kit.ts` reúne camadas em bitmap, sprites, brilhos, bandeiras, pessoas articuladas, multidão, fogos e partículas. `mapArt` prende efeitos a pontos da pintura.
- `theme-moments.ts` avisa o cenário sobre cartas abertas, acertos, erros e o fim da partida. O aviso é de mão única. `ThemeCelebration` usa os mesmos momentos para lançar peças na frente do jogo e não desenha nada fora deles.
- Para criar um tema: id em `ThemeMode`, `THEME_OPTIONS`, tokens, perfil de áudio, comemoração em `celebrations.ts`, nome no catálogo de textos, cena no registro e miniatura em `public/theme-previews`.
- Temas salvos anteriormente continuam válidos; o provider rejeita qualquer valor fora do catálogo e retorna ao default compartilhado.

## Ciclo de vida e recuperacao de sessoes

- `src/modules/game/domain/session-start.ts` compara versões sem acessar storage ou rede. Identidades diferentes retornam `different-sessions`; somente o mesmo ID pode resultar em `local-ahead`, `cloud-ahead` ou `conflict`.
- `useSessionStartup` reúne a sessão ativa e o histórico do dispositivo com as sessões ativas/arquivadas da conta antes de habilitar o sync automático. `canResumeWithoutAsking` abre direto a partida deste aparelho quando a conta não traz nada novo; nos outros casos, a escolha do anfitrião encerra esse gate.
- `useOfflineSession` opera somente o repositório/cache do navegador. `useCloudSync` é o único writer remoto do dashboard, evitando flush duplicado ou uma escrita que contorne o gate de entrada.
- `SessionStartModal` é não descartável: a aplicação não inicia reconciliação enquanto houver uma decisão de recuperação pendente ou a nuvem estiver indisponível.
- O repositório local preserva snapshots por ID e emite um evento interno depois de mutações. O evento cobre múltiplos consumidores React na mesma aba, porque o evento nativo `storage` não é disparado no documento que fez a escrita.
- A migration `0011_session_lifecycle.sql` materializa `online_sessions.session_client_id` e oferece `save_online_session_snapshot`. A RPC usa `auth.uid()`, lock transacional por conta e arquivamento atômico da sessão ativa anterior antes de inserir ou reativar a escolhida.
- Autosave, flush explícito e keepalive usam a mesma RPC. Se ela falhar, o snapshot fica pendente; o cliente não recorre a uma escrita parcial que possa arquivar uma sessão sem salvar a próxima.
- O modal de conflito do sync continua como proteção de baixo nível, mas o dashboard só habilita o sync depois da decisão de entrada. Pontuação, turnos, mímica e a API pública de `useTriviaSession` não participam desse fluxo.

## Internacionalização

- `src/shared/i18n/i18n.ts` inicializa `i18next` e `react-i18next`, aplica o idioma no elemento `<html>` e persiste a preferência pelo `storageService`.
- Os catálogos são divididos nos namespaces `common`, `landing`, `play`, `control`, `auth` e `game` em `src/shared/i18n/locales/<locale>`.
- Português do Brasil (`pt-BR`) é o idioma padrão e fallback. Espanhol e inglês ainda não estão publicados.
- Componentes e mensagens de serviço não mantêm texto de interface literal. `npm run i18n:check` fiscaliza JSX, atributos acessíveis, toasts, confirmações e retornos de importação em `.ts`/`.tsx`.
- Regras de domínio retornam dados neutros; a camada de apresentação transforma esses dados em frases traduzidas. Conteúdo criado pelo usuário e nomes de filmes/perguntas não são traduzidos.
- Para adicionar um idioma: criar os seis catálogos, registrá-lo em `resources.ts`, traduzir exemplos de importação e executar `i18n:check`, testes, lint e build.
