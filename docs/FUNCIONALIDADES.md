# Funcionalidades

Mapa funcional do projeto com foco no que existe hoje, no que esta em migracao e no que ainda esta planejado.

## Status usados neste documento
- `ativo`: funcionalidade disponivel no app atual
- `interno`: existe no codigo, mas com foco tecnico ou de evolucao
- `em migracao`: existe no produto, mas ainda esta sendo consolidada
- `planejado`: documentado, mas ainda nao entregue como experiencia completa

## Fluxo principal
- `ativo`: rota `/` com `Continuar`, `Nova partida` e `Experimentar com exemplo`
- `ativo`: rota `/control?mode=...` com a preparação e o jogo
- `ativo`: fallback de rotas volta para a landing page
- `ativo`: app instalável no celular, tablet e computador, que abre e joga sem internet depois da primeira visita
- `ativo`: no app instalado, `Controlar pelo celular` lê o código da partida com a câmera ou aceita o link colado
- `ativo`: no Android, o voltar fecha a pergunta ou a janela aberta em vez de sair da partida
- `ativo`: nao existe rota `/display`

## Estilos de partida
- `ativo`: `Demo` inicia com dados prontos, permite variar a escala de times/perguntas e não salva progresso
- `ativo`: `Partida completa` inicia a configuração real e mantém autosave local no navegador
- `interno`: `demo | offline | online` permanecem no tipo `GameMode` para compatibilidade; a interface não apresenta “offline” como estilo
- `ativo`: conta é uma capacidade opcional da partida completa e acrescenta backup remoto, restauração, histórico, QR e identidade

## Tela do jogo
- `ativo`: preparação em dois passos, times e depois filmes; perguntas e pontos de cada filme entram na hora, por texto colado, por arquivo ou durante a partida
- `ativo`: configuracao de times e participantes
- `ativo`: criacao, edicao e remocao de colunas de filmes
- `ativo`: criacao, edicao e remocao de tiles de perguntas
- `ativo`: exibicao de status da sessao, turno atual e progresso do board
- `ativo`: sortear pergunta, desfazer e placar sempre à mão; o resto fica em um único menu
- `ativo`: regras da partida para ler na TV, na preparação e no menu
- `ativo`: bônus opcional para carta sorteada, definido por quem conduz; começa desligado

## Ajuda
- `ativo`: assuntos em grupos, com busca, passos e vídeos curtos, no menu do jogo e na preparação
- `ativo`: `Ver como funciona`, na tela inicial e na Ajuda: vídeo de apresentação sem som, com legendas e partes que se abrem com um toque
- `interno`: `node scripts/record-promo.mjs` regrava esse vídeo (`public/promo`) e os tempos das partes jogando uma partida com TV e celular; regravar quando uma tela filmada mudar
- `interno`: `node scripts/record-help-videos.mjs [assunto...]` regrava os vídeos de `public/help` jogando o app; regravar quando uma tela filmada mudar

## Board e progresso do jogo
- `ativo`: tiles com estados `available`, `active` e `answered`
- `ativo`: encerramento automatico quando todas as tiles estao `answered`
- `ativo`: contadores de perguntas totais e respondidas
- `ativo`: carta em tela cheia com a pergunta, resposta escondida, cronômetro e pontuação em um toque

## Times, participantes e turnos
- `ativo`: pontuacao agregada por time
- `ativo`: sorteio opcional de times no pré-jogo, com lista única de pessoas, quantidade de times configurável, formação balanceada e preview antes de salvar
- `ativo`: reorganização pré-jogo preserva IDs, papéis e e-mails, sem criar um segundo motor de turnos
- `ativo`: participante ativo e proximo participante derivados da sequencia de turnos
- `ativo`: sequencia simples ou balanceada conforme a quantidade de perguntas
- `ativo`: preview da ordem da partida quando a sessao ja tem times validos e perguntas no board
- `ativo`: reorganizacao manual dos proximos turnos sem apagar o historico ou trocar o participante atual
- `ativo`: edição manual da jogada atual e das próximas, com confirmação, ponto de retorno e desfazer
- `ativo`: alteracao de elenco durante o trivia preserva o passado e inclui participantes novos apenas na ordem futura possivel
- `ativo`: preview usa a sequencia real, destaca o turno atual e permite reorganizar o futuro
- `ativo`: checkpoint local antes de salvar alterações reais de times ou participantes em qualquer partida completa

## Pontuacao
- `ativo`: desfazer jogadas de trivia e mímica, uma por vez, também depois de recarregar
- `ativo`: pontuacao de trivia por tile respondida
- `ativo`: pontuacao de mimica com modos `full-current`, `half-current`, `steal`, `everyone` e `void`
- `ativo`: ranking por time com ordenacao por pontuacao
- `ativo`: registro de historico de mímica na sessao
- `ativo`: mímica com cursor próprio e alternância balanceada igual à do trivia
- `ativo`: escolha entre continuar do turno deixado pelo trivia ou começar do primeiro participante
- `ativo`: organizações `Alternada`, `Aleatória` e `Por time` controlam a ordem realmente executada

## Biblioteca e conteudo
- `ativo`: biblioteca de perguntas com busca e edição no lugar
- `ativo`: importacao de perguntas por arquivo ou texto colado, com prévia para conferir e desmarcar cada pergunta
- `ativo`: pedido pronto para levar à IA da pessoa e trazer ideias de perguntas de volta, sem custo nem chave
- `ativo`: roleta com lista temporária, independente dos filmes da Biblioteca e do trivia atual
- `ativo`: entrada manual de filmes sempre disponível na roleta
- `ativo`: autocomplete opcional de título e ano pela Apple/iTunes, sem chave; falhas externas não bloqueiam nem exibem erro

## Persistencia e sessao
- `ativo`: salvar sessao atual
- `ativo`: carregar sessao salva
- `ativo`: manter historico de ate 20 sessoes
- `ativo`: restaurar a partida completa ativa a partir do armazenamento local
- `ativo`: continuar direto a partida deste aparelho; escolher entre versões só quando a conta traz algo diferente
- `ativo`: comparar versões da mesma sessão por histórico de eventos e mostrar a última ação, progresso, placar, times e horário de cada origem
- `ativo`: tratar IDs diferentes como partidas independentes, preservando ambas em vez de aplicar last-write-wins entre jogos distintos
- `ativo`: consultar e retomar sessões locais ou remotas arquivadas; falha da nuvem mantém o estado local e oferece retry
- `ativo`: trocar a sessão ativa na nuvem por RPC atômica, com retry seguro do autosave e do keepalive
- `ativo`: reset granular de pontos, perguntas, filmes, tema, times e participantes

## PIN e acesso
- `ativo`: PIN padrao centralizado em constante compartilhada
- `ativo`: PIN customizado por repository
- `ativo`: biblioteca pode ser protegida por PIN quando o host configurar um
- `ativo`: reset usa confirmacao explicita, nao depende de PIN fixo

## Tema e interface
- `ativo`: 60 temas animados em sete grupos (essenciais, países, grandes eventos, festas, fantasia, mundos de jogo e filmes), com filtro por grupo e miniatura da própria cena
- `ativo`: países `argentina`, `brazil`, `portugal`, `mexico`, `japan`, `france` e `italy`
- `ativo`: eventos de 2027 (futebol feminino, eclipse solar, festival da canção, expos de Yokohama e Belgrado, Pan-Americanos, atletismo, basquete, rúgbi e críquete) e a final de 2026
- `ativo`: cenários originais inspirados em filmes (vermes do deserto, dinossauros, monstros gigantes, escola de magia, piratas, buraco negro e outros)
- `ativo`: o cenário e uma chuva de peças do tema comemoram acertos e o fim da partida
- `ativo`: troca de tema em runtime com persistencia local
- `ativo`: animação na taxa da tela (até cerca de 75 quadros por segundo), com qualidade adaptável, pausa em aba oculta e cena parada em movimento reduzido
- `ativo`: cada cena é baixada só quando o tema é escolhido
- `ativo`: foto da conta no cabeçalho e na landing, com fallback por iniciais

## Controle e ritmo da rodada
- `ativo`: cartas em dobro, secretas, de zero a cinco por partida
- `ativo`: aposta final com carta do quadro ou pergunta em voz alta
- `ativo`: indicação do Joguntô como outros jogos, no início e no placar final
- `ativo`: controle da partida pelo celular de quem conduz, por QR, sem conta
- `ativo`: lista secreta de mímica guardada só no celular
- `ativo`: turma no celular, sem conta, para avaliar as perguntas; nota de quem conduziu e pergunta favorita no placar final
- `ativo`: ritmo da rodada em três níveis (`Como antes`, `Discreto`, `Expressivo`)
- `ativo`: placar final só com a confirmação de quem conduz

## Conta e recursos conectados
- `ativo`: Supabase como backend oficial de conta, sessão, snapshots e histórico
- `ativo`: sincronização remota em background com estado pendente e retry, sem bloquear o jogo
- `ativo`: autenticação por e-mail e senha, recuperação e vínculo de participações
- `ativo`: um QR/link permanente por partida sincronizada para escolher o próprio participante
- `ativo`: reserva opcional por e-mail, atualização de status e desvinculação auditada pelo host
- `ativo`: QR local sem envio do token para serviços externos
- `ativo`: finalização normalizada idempotente por conta + `TriviaSession.id`
- `ativo`: reabertura protegida do histórico e de partidas locais finalizadas; sempre cria uma cópia e pergunta se deve continuar o estado final ou recomeçar a estrutura
- `ativo`: avatar opcional de perfil com recorte, reposicionamento e zoom; processado localmente para WebP 512×512 leve e exibido no elenco, turnos, placar, claims e histórico compartilhado
- `ativo`: fallback por iniciais quando não há avatar ou a imagem não carrega; demo e partidas deslogadas não consultam identidades remotas
- `planejado`: campeonatos e histórico agregado cross-session
- `planejado`: leaderboards agregados por campeonato e conta

## Idiomas e texto
- `ativo`: toda a interface e mensagens operacionais usam catálogos i18n tipados por namespace
- `ativo`: português do Brasil como idioma padrão e fallback, com preferência persistida
- `ativo`: verificação automática `npm run i18n:check` contra novos textos estáticos fora dos catálogos
- `planejado`: catálogos e seletor para espanhol e inglês

## Onde aprofundar
- Regras funcionais: [REGRAS-DE-NEGOCIO.md](./REGRAS-DE-NEGOCIO.md)
- Estrutura tecnica: [ARQUITETURA.md](./ARQUITETURA.md)
- Evolucao do online: [online/README.md](./online/README.md)
