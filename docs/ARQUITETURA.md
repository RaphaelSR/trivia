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

## Temas e cenários

- `THEME_OPTIONS` é o catálogo canônico, mostrado pelo `ThemePicker` e organizado pelas categorias explícitas `classic`, `animated`, `game` e `cinema`.
- `themeTokens.ts` controla cor, contraste, superfícies e backdrop. `ThemeBackground` adiciona somente decoração visual e nunca participa do domínio ou da persistência da partida.
- Cenários leves usam CSS/DOM local; os 13 cenários completos combinam arte raster local em AVIF/WebP, vinheta de contraste e uma camada procedural resolvida pelo registro de `LivingThemeCanvas`.
- O navegador seleciona AVIF ou WebP e só aplica o par do tema ativo. O renderer procedural também é importado sob demanda; a arte fica visível enquanto o pequeno chunk da cena carrega.
- Não há API, serviço, asset externo, chave ou nova dependência de runtime.
- Os mundos de jogo vivos são `web-city`, `neon-grand-prix`, `pixel-bomb-arena`, `shadow-dojo`, `wasteland-rooftops`, `enchanted-kingdom` e `starfighter-battle`. As cenas de cinema vivas são `deep-space`, `midnight-cinema`, `underwater`, `moonlit-liner`, `castaway-island` e `family-noir`.
- Elementos narrativos que precisam cruzar o primeiro plano, como a silhueta de `web-city`, vivem em uma camada SVG separada, marcada como decorativa e `pointer-events: none`; no mobile recebem trajetória e escala próprias para não cobrir as cartas.
- O canvas limita a animação a 30 FPS, DPR a 1,5 e quantidade de elementos conforme a largura. A animação pausa quando `document.hidden` e vira um quadro estático em `prefers-reduced-motion`.
- O tema Brasil permanece exatamente como estava; o canvas legado de Páscoa continua isolado e congela em movimento reduzido.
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
