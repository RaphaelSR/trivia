# Regras de Negocio

## Estilos de partida e conta
- A interface oferece dois estilos: `Demo` e `Partida completa`.
- `Demo`: inicia com dados de exemplo, aceita presets de times/jogadores/perguntas, não persiste progresso e não acessa serviços de conta.
- `Partida completa`: inicia a configuração real, salva automaticamente neste navegador e funciona sem login ou rede.
- Conta é opcional. Quando autenticada e com Supabase disponível, a partida completa também sincroniza, cria histórico remoto e libera convite/identidade.
- O contrato interno `GameMode = demo | offline | online` permanece compatível com URLs e dados antigos. Esses valores não devem ser usados como substituto do estado real de autenticação/sincronização.

## Sessao
- Uma sessão contém: metadados, tema, times, participantes, board, turno ativo e histórico de mímica.
- A partida completa ativa pode ser restaurada do armazenamento local, independentemente de login.
- O histórico mantém no máximo 20 sessões salvas. Rascunhos vazios não contam e nunca removem uma partida com conteúdo.
- Se o navegador ficar sem espaço, os pontos de retorno são apagados para a partida caber. Se ainda assim não couber, um aviso fica na tela até uma gravação dar certo.
- A tela inicial oferece `Continuar` (a partida ativa deste aparelho) e `Nova partida`. Se a ativa ainda nem começou, também oferece a última em andamento. Abrir ou recarregar o jogo sem pedido explícito continua a partida ativa.
- O jogo só pergunta qual partida abrir quando há dúvida: a conta tem outra partida ativa, uma versão mais avançada ou divergente da mesma, ou não há partida ativa no aparelho mas existem outras salvas. Nenhuma origem substitui outra antes dessa decisão.
- `Nova partida` guarda a atual antes de criar outra. O pedido vale uma vez: recarregar não cria mais uma.
- Cada partida nova recebe um `TriviaSession.id` exclusivo. Criar uma partida não reseta nem reaproveita o ID da anterior; o estado anterior permanece como sessão salva.
- Dispositivo e nuvem só representam versões comparáveis quando possuem o mesmo `TriviaSession.id`. IDs diferentes são partidas distintas e nunca são mesclados nem escolhidos por data automaticamente.
- Para o mesmo ID, um `eventLog` que contém integralmente o outro é a versão mais avançada. Históricos divergentes exigem escolha humana; timestamp é contexto, não autorização para descartar progresso.
- O seletor de entrada informa origem, atualização, perguntas respondidas, placar, times e última ação legível. Sessões locais e remotas arquivadas continuam disponíveis para retomada.
- Se a listagem da nuvem falhar, o jogo local permanece intacto e a interface oferece nova tentativa. A falha não autoriza sobrescrever a nuvem nem oculta a incerteza.
- Uma partida é salva assim que tiver qualquer conteúdo, mesmo sem times. Jogadas são gravadas na hora; as demais mudanças, em até 1 segundo ou ao sair da página.
- Ao escolher entre versões diferentes da mesma partida, a versão preterida vira ponto de retorno em `Versões`. Se não houver espaço para guardá-la, a troca é cancelada.
- Trocar de partida salva antes a que está aberta. `Sair da partida` salva e volta ao início.
- Um registro local ilegível é copiado para uma chave de recuperação antes de qualquer nova gravação. Listas ausentes são completadas sem descartar o restante.

## Board
- O board é formado por colunas de filmes.
- Cada coluna tem tiles de perguntas.
- Estados válidos de tile: `available`, `active`, `answered`.
- O jogo termina quando todas as tiles estiverem em `answered`.
- O placar final nunca abre sozinho. Quem conduz pede em `Ver resultado` ou em Menu, `Placar final`, e confirma. Ver o resultado não encerra nem altera a partida: perguntas e mímicas continuam possíveis.
- A apresentação da jogada (pontos, depois a vez) é só visual e pode ser pulada com um toque. A sessão muda e é salva na hora.
- A sessão que acabou de responder a última tile continua ativa para o fluxo normal de mímica. A proteção de reabertura não interrompe essa transição.

## Times e participantes
- Pontuação é agregada no nível do time.
- Participantes pertencem a um time e entram na sequência de turnos pela ordem dos membros.
- Se houver sequência regenerada, deve manter alternância entre times sempre que houver mais de um time elegível.
- Antes de qualquer pergunta ser revelada ou pontuação registrada, o host pode reunir o elenco em uma lista e sortear uma nova formação balanceada.
- O sorteio preserva a identidade, o papel e o e-mail opcional de participantes existentes; somente a associação aos times muda.
- Aplicar a prévia do sorteio altera apenas o rascunho. A sessão muda no salvamento normal e continua usando o mesmo motor de turnos e checkpoint de elenco.
- Depois de o jogo começar, o sorteio é bloqueado; a gestão manual e a reconciliação segura do futuro continuam disponíveis.

## Turnos
- Sem perguntas, a sequência usa alternância simples entre times.
- Com perguntas, a sequência usa alternância balanceada pelo total de tiles.
- Uma rodada fecha quando todos os participantes ativos aparecerem ao menos uma vez.
- Em times desiguais, times menores podem repetir participantes antes de times maiores completarem a rodada.
- A preview de ordem deve ser derivada da mesma sequência real usada pelo jogo.
- Ao dar wrap-around na sequência, ela pode ser regenerada para evitar time repetido entre o fim e o novo começo.
- Alterar times ou participantes durante o trivia preserva o turno atual e tudo que já foi jogado; somente a ordem futura é reconciliada.
- Um participante adicionado durante o trivia entra na primeira posição futura justa do seu time. Se não houver perguntas suficientes até essa posição, ele não recebe turno retroativo.
- A ação manual de reorganizar turnos nunca reescreve o passado da sessão.
- Quem controla a partida pode editar a jogada atual e as próximas: trocar a pessoa, adiantar, atrasar, tirar, encaixar alguém em seguida ou tirar uma pessoa de todas as próximas. O total de jogadas não muda: ao tirar uma, a vaga do fim vai para quem jogou menos.
- Ao tirar uma pessoa das próximas jogadas, alguém do mesmo time joga no lugar; sem colegas, a vaga vai para os outros times. O elenco e os pontos dela não mudam.
- A edição manual pode repetir o mesmo time em seguida; a confirmação avisa.
- Editar, refazer a ordem e passar a vez pedem confirmação, criam um ponto de retorno e podem ser desfeitos no aviso.
- Uma ordem editada continua valendo ao mudar perguntas, nomes ou cores e ao desfazer jogadas. Mudar quem está em cada time, refazer a ordem ou chegar ao fim da sequência com cartas sobrando volta à ordem automática.
- Adicionar ou remover filmes e perguntas durante o trivia também preserva o turno atual e os já jogados; só os turnos futuros são encurtados ou completados.
- Salvar uma alteração de times ou participantes durante uma partida ativa cria antes um checkpoint local `Antes de alterar times e participantes`, exceto em `Demo`.
- Esse checkpoint guarda o elenco e a ordem anteriores; a sessão atualizada continua seguindo o autosave local e, com login, a sincronização online normal.

### Exemplo canonico com tres times desiguais
- Time A: `A1`
- Time B: `B1`, `B2`
- Time C: `C1`, `C2`, `C3`
- Ordem balanceada de uma rodada completa: `A1 -> B1 -> C1 -> A1 -> B2 -> C2 -> A1 -> B1 -> C3`.
- A alternância entre times tem prioridade; por isso integrantes de times menores podem repetir.

## Pontuacao de trivia
- A carta abre com a pergunta à mostra e a resposta escondida. Fechar sem pontuar devolve a carta ao quadro e mantém a vez.
- Um toque aplica o resultado, sem confirmação: `Acertou` (valor cheio), `Parcial` (metade), `Errou` (metade para cada um dos outros times), `Anular` (ninguém pontua) e `Dividir pontos` (livre). Em todos a vez avança.
- Perguntas podem receber valor cheio, parcial ou nulo conforme a distribuição aplicada pelo controle.
- Ao pontuar uma tile de trivia, ela passa para `answered` e registra quem respondeu, quantos pontos recebeu e quando.
- Pontos dados a outro time pertencem ao time inteiro, nunca a quem errou. O registro guarda quem jogou em `actorId`, separado de quem recebeu.
- Uma jogada pode ter vários recebedores. O `eventLog` é a fonte do detalhamento; `answeredBy` atende às partidas antigas sem esse registro.

### Bonus do sorteio
- Começa desligado: sem ele, carta sorteada e carta escolhida valem o mesmo. Partidas antigas continuam sem bônus.
- Quem conduz define o valor na preparação ou em Menu, `Regras do jogo`, de 0 a 50, de 5 em 5. Fica em `TriviaSession.drawBonus` e vale para as próximas cartas; jogadas feitas não mudam.
- Só vale para carta aberta pelo sorteio e só soma em `Acertou`. `Parcial`, `Errou` e a sugestão de `Dividir pontos` usam o valor da carta.
- Com a pergunta aberta, um toque tira ou devolve o bônus daquela carta, na TV ou no celular.
- O registro guarda o valor da carta em `basePoints` e o total recebido em `pointsAwarded`. Desfazer devolve os dois juntos.

## Desfazer
- `Desfazer` volta a última jogada, de pergunta ou de mímica, e pode ser repetido até o início da partida. Nunca refaz. Depois de recarregar, alcança as últimas 29 jogadas; ao reabrir uma partida deixada por outra, as últimas 5.
- Voltam pontos, estado das cartas, registro de jogadas e a vez. Nomes, times, filmes e perguntas editados depois da jogada ficam como estão; se o elenco mudou, a vez atual não é mexida.
- Uma mímica `everyone` conta como uma jogada só.
- Nas partidas salvas, funciona também depois de recarregar, a partir dos pontos de retorno guardados neste aparelho.

## Pontuacao de mimica
- Modos válidos:
  - `full-current`
  - `half-current`
  - `steal`
  - `everyone`
  - `void`
- A pontuação de mímica gera um registro próprio em `mimicaScores`.
- No placar individual, a mímica conta para quem a fez somente quando os pontos foram para o time dessa pessoa.

## Reset
- `Jogar de novo`, a opção inicial, zera os pontos e reabre todas as cartas, com os mesmos times e perguntas.
- Zerar uma partida encerrada abre outra, com `TriviaSession.id` novo: a que terminou continua em `Minhas partidas` e no histórico, e a nova rodada também poderá ser gravada. Na demo e em partidas em andamento, o ID é mantido.
- Zerar só a pontuação limpa juntos o placar dos times, a mímica e o registro de jogadas. As cartas respondidas continuam respondidas.
- Remover times remove também participantes, turnos e pontuação.
- Remover times, participantes ou filmes leva de volta à preparação.

## Ordem da mimica
- A mímica usa os mesmos times, participantes e regra de alternância balanceada do trivia.
- Trivia e mímica mantêm cursores independentes porque avançam por eventos diferentes.
- Ao abrir a mímica, o host escolhe o ponto de partida:
  - continuar do turno deixado pelo trivia;
  - começar do primeiro participante.
- A escolha do ponto de partida não altera a organização da ordem.
- Modos de organização disponíveis:
  - `alternate`: regra padrão; alterna times e repete integrantes dos times menores quando necessário;
  - `shuffle`: embaralha os participantes da rodada;
  - `team-shuffle`: embaralha a ordem interna de cada time e mantém a alternância balanceada entre times.
- A mímica não depende da quantidade de perguntas restantes. Todo participante atual entra na sua rotação.
- Pontuar ou anular uma mímica avança apenas o cursor da mímica e não modifica o turno do trivia.

## PIN e biblioteca
- O PIN padrão é compartilhado por constante do sistema.
- `demo` usa PIN padrão fixo.
- A partida completa pode sobrescrever o PIN pelo repositório correspondente.
- Se não houver PIN customizado configurado, a biblioteca pode abrir sem bloqueio.
- Abrir um arquivo com um filme que já está no quadro troca as perguntas ainda não jogadas dele. Colar texto soma: nada some, e uma pergunta repetida só tem a resposta e os pontos atualizados. Cartas já jogadas nunca são reabertas nem removidas pela importação.

### Cartas em dobro
- É opcional e começa em zero. Quem conduz escolhe de 1 a 5 cartas na preparação ou em `Regras do jogo`.
- O jogo sorteia quais são e não as marca no quadro, no celular de controle nem no arquivo da partida. Só se descobre ao abrir. Recarregar não muda quais são; jogar de novo muda. Acrescentar ou tirar perguntas no meio da partida pode trocar as que ainda não foram abertas.
- Só `Acertou` leva o dobro. Parcial, erro e divisão seguem o valor da carta. Se a carta também foi sorteada, os dois valores somam.
- Com a pergunta aberta, um toque tira ou devolve o valor a mais daquela carta.

### Aposta final
- É opcional, fica no menu e não faz parte da vez: todos os times jogam uma pergunta juntos, e a ordem das jogadas não muda.
- Entra a carta disponível mais valiosa do filme escolhido ou uma `Pergunta em voz alta`, que não precisa estar no quadro.
- Cada time aposta até os pontos que tem. Quem tem menos de 10 pode apostar 10. Time sem aposta não participa.
- Acertou, soma a aposta. Errou, perde a aposta, sem ficar abaixo de zero. Os pontos são do time inteiro, não de uma pessoa.
- É uma jogada só: `Desfazer` devolve os pontos de todos e a carta. A pergunta em voz alta fica no histórico da partida e sai ao desfazer ou jogar de novo.
- O valor da carta e as cartas em dobro não contam na aposta.
- Com conta: o histórico espera enquanto a aposta estiver aberta. Ele é imutável e fecha 30 segundos depois da última carta; uma aposta feita depois disso vale só no placar da partida, e a tela avisa antes.
- Enquanto a aposta está aberta, o controle pelo celular espera.

### Ideias com IA
- O Trivia não conversa com nenhuma IA. Ele monta um pedido, a pessoa leva à IA que já usa e cola a resposta em `Colar texto`.
- O que volta é tratado como texto comum: nada é executado, e só vira pergunta o que estiver no formato de filme, nível, pergunta e resposta.
- Antes de ir ao quadro, toda pergunta colada pode ser lida e desmarcada. `Conferir na Wikipédia` só abre uma busca: o jogo não afirma que a resposta está certa.

## Controle pelo celular
- É opcional e vale em qualquer estilo de partida, inclusive `Demo`, somente depois que alguém abre Menu, `Controlar pelo celular`. Sem isso, nenhuma conexão é aberta.
- O notebook é a única autoridade: o celular envia pedidos e mostra o retrato que recebe. Mouse e celular funcionam ao mesmo tempo.
- Quem tem o código controla a partida. Ele é aleatório, sai da TV quando o primeiro celular entra, vale para a partida e a aba em que foi criado e deixa de valer em `Desconectar` ou ao abrir outra partida, inclusive em `Jogar de novo`.
- Cada pedido diz qual versão da tela a pessoa via. Se o jogo já mudou, o pedido é recusado e o celular avisa. Um pedido repetido pela rede vale uma vez só, e dois celulares tocando juntos não pontuam a mesma carta.
- O celular não recebe os pontos dos times. A resposta da carta aberta chega a quem tem o código, que é quem conduz.
- Janelas de edição ou decisão abertas no notebook bloqueiam o celular até serem fechadas.
- A resposta só aparece no celular depois de um toque, e mostrá-la ali não a mostra na TV.
- A lista de mímicas fica guardada só no celular e nunca é enviada ao notebook. Pontuar passa para a próxima palavra, escondida; desfazer volta uma.
- Com o placar escondido na TV, os avisos confirmam a jogada sem dizer pontos nem quem ganhou.
- O placar final aparece só na TV. O celular não mostra quem venceu, porque quem conduz também pode estar jogando.
- Perder a conexão nunca altera nem interrompe a partida.

## Turma no celular
- É opcional: quem conduz escolhe entre controlar sozinho ou usar Menu, `Abrir para a turma`. Sem isso, nenhuma conexão é aberta.
- O código da turma é outro, separado do controle. Com ele só se vê a pergunta aberta (ou a última jogada) e se avalia. Ele nunca pontua, não abre cartas e não recebe respostas, pontos nem e-mails.
- Cada pessoa diz quem é, sem conta, ou entra como `Não estou jogando`. É uma escolha de confiança: o nome não é conferido.
- A avaliação é `Boa pergunta`, `Difícil demais` ou `Confusa`. O time que responde não avalia a própria pergunta. Vale uma por pessoa e por pergunta, e dá para mudar até a pergunta seguinte.
- Avaliações nunca mudam pontos, vez ou resultado. Quem decide se a resposta está certa continua sendo quem conduz, de viva voz.
- No placar final, e só nele, aparece a `Nota de quem conduziu`, de 0 a 10: boa vale 10, difícil demais vale 5 e confusa vale 0. Com menos de 3 avaliações não há nota. A pergunta favorita precisa de pelo menos dois `Boa pergunta` e não pode empatar.
- As avaliações ficam na partida. Jogar de novo ou zerar o jogo começa sem nenhuma.

## Conta e reivindicação
- Conta, claim e avatar não fazem parte de `TriviaSession` e nunca alteram pontuação, turnos ou alternância.
- Cada nova partida completa recebe um `TriviaSession.id` opaco e exclusivo. O ID é a chave de idempotência da finalização e também separa o QR da partida anterior; versões antigas com o ID fixo `empty-session` são atualizadas localmente de forma determinística ao serem abertas.
- No placar final de uma partida sincronizada, `Guardar no meu perfil` abre o mesmo convite dos jogadores.
- `Demo` não faz chamadas de conta, claim ou avatar. Uma partida completa deslogada também não faz essas chamadas.
- Em uma partida completa autenticada e sincronizável, o host pode gerar um único link `/claim?session=` depois de enviar o elenco atual.
- Uma conta pode ocupar no máximo um participante por sessão; um participante pode ter no máximo um claim ativo.
- Repetir o próprio claim do mesmo participante é idempotente.
- Cadastro iniciado pelo QR deve voltar ao mesmo `/claim` depois da confirmação de e-mail; somente parâmetros UUID de claim conhecidos podem ser preservados no redirect.
- Ao reabrir o QR, um claim ativo da própria conta deve ser reconhecido sem nova seleção e oferecer acesso ao gerenciamento do avatar.
- Falha ou timeout da autenticação, listagem ou claim libera nova tentativa e nunca bloqueia a partida; a idempotência da RPC protege repetições.
- E-mail opcional válido reserva o slot para o mesmo e-mail autenticado; vazio ou inválido não reserva e não bloqueia o jogo.
- Renomear ou mover preserva o claim pelo ID do participante. Remover revoga o vínculo na próxima reconciliação.
- A correção do host apenas desvincula, com confirmação e registro de ator/data; outra pessoa reivindica depois.
- O mesmo token continua válido no histórico normalizado após o fim da partida.
- Links antigos `/claim?token=` e `/claim?game=` permanecem compatíveis.
- Finalizar novamente a mesma partida sincronizada deve devolver o mesmo jogo normalizado, sem duplicar histórico.
- A partida encerrada vai para o histórico 30 segundos depois da última carta, ou na hora ao sair, fechar a página ou trocar de partida. Desfazer nesse tempo cancela o envio.
- Um envio que falhou é repetido ao abrir o jogo com a mesma conta, mesmo que outra partida esteja aberta. Importar uma partida encerrada que já está no histórico não cria outro registro.
- Depois de enviada, desfazer muda só a partida deste aparelho. Mímicas jogadas depois do fim são acrescentadas ao histórico; nenhuma jogada já gravada muda.
- Se o envio ao histórico falhar, ele é tentado de novo quando a mesma conta reabrir a partida neste navegador.
- Avatar é opcional, pertence à conta e não renomeia o participante dentro de uma partida.
- Antes do upload, a pessoa pode reposicionar e aproximar a imagem. O arquivo final é WebP 512×512, busca ficar em até 350 KB e nunca ultrapassa 1 MB; a imagem fica no Storage, não em base64 dentro do banco.
- A origem aceita JPEG, PNG ou WebP de até 5 MB; antes do upload, o navegador aplica o recorte escolhido, redimensiona para `512x512` e gera WebP de até 1 MB.
- Troca e remoção preservam o avatar anterior quando a operação não pode ser concluída; falhas de imagem ou rede usam iniciais e não bloqueiam o jogo.
- O host vê avatar apenas de contas com claim ativo em sua sessão; no histórico, somente dono e participantes vinculados consultam as identidades daquele jogo.
- `Demo` e partidas completas sem conta usam somente iniciais e não chamam Storage nem RPCs de avatar.

## Partidas finalizadas e reabertura

- Uma partida normalizada em `games` e seu `game_raw_snapshots` são histórico imutável; a interface nunca os transforma novamente na mesma sessão ativa.
- Ao reabrir uma partida finalizada — no histórico da conta ou em `Partidas salvas` — o usuário escolhe explicitamente entre:
  - continuar de onde parou, preservando placar, perguntas respondidas, turnos, eventos e mímica;
  - recomeçar com times, participantes, filmes, perguntas e tema, zerando placar e progresso.
- As duas escolhas criam um novo `TriviaSession.id`. A partida original, seus claims, QR e chave idempotente permanecem intactos.
- Antes de tornar a cópia ativa, o estado corrente é salvo como partida local separada. Falha de armazenamento cancela a troca sem alterar o jogo aberto.

## Roleta de filmes
- A roleta é independente do trivia atual e não importa filmes do board ou da Biblioteca.
- Os candidatos são adicionados em uma lista temporária criada a cada abertura da roleta.
- A digitação manual deve estar sempre disponível.
- Sugestões externas de título e ano são opcionais; qualquer falha do provedor deve ser ignorada sem impedir a inclusão manual ou o sorteio.

## Tema e interface
- Temas válidos: `light`, `dark`, `cinema`, `retro`, `matrix`, `brazil`, `argentina`, `portugal`, `mexico`, `japan`, `france`, `italy`, `womens-cup-2027`, `world-cup-2026`, `eclipse-2027`, `song-festival-2027`, `flower-expo-2027`, `expo-belgrade-2027`, `pan-american-2027`, `athletics-2027`, `basketball-2027`, `rugby-2027`, `cricket-2027`, `carnival`, `easter`, `sao-joao`, `halloween`, `christmas`, `new-year`, `kawaii`, `storybook`, `enchanted-kingdom`, `underwater`, `neon-city`, `web-city`, `neon-grand-prix`, `pixel-bomb-arena`, `shadow-dojo`, `wasteland-rooftops`, `starfighter-battle`, `deep-space`, `midnight-cinema`, `moonlit-liner`, `castaway-island`, `family-noir`, `desert-worms`, `dinosaur-island`, `living-moon`, `giant-monsters`, `magic-school`, `epic-quest`, `pirate-sea`, `folding-city`, `black-hole`, `forest-spirits`, `toy-room`, `ice-kingdom`, `greek-odyssey`, `hero-league` e `pink-world`.
- `src/shared/constants/theme.ts` é o catálogo canônico de temas e a única fonte do seletor.
- O catálogo é dividido em `essential` (dia a dia), `country` (países), `event` (grandes eventos), `party` (festas), `dream` (fantasia), `game` (mundos de jogo) e `cinema`. Nomes e arte são originais: sem marcas, logotipos, mascotes, troféus ou personagens de obras e competições existentes.
- O id de um tema fica gravado no navegador de quem o escolheu: temas podem ganhar outra arte, mas nunca são renomeados ou removidos.
- Cenários são decorativos e locais. Eles podem comemorar um acerto ou o fim da partida, mas só recebem o aviso: falha visual ou movimento reduzido não altera board, pontuação, turnos ou persistência.
- Animações respeitam `prefers-reduced-motion` e a opção de efeitos visuais (completos, suaves ou parados; parado mostra a cena imóvel), não piscam mais de 3 vezes por segundo e não dependem de assets remotos.
- Controles com fundo `--color-primary` devem usar `--color-on-primary`, mantendo contraste AA em todo o catálogo.
- Cenários limitam densidade no celular e resolução em telas grandes, baixam a qualidade sozinhos em aparelhos lentos, pausam em aba oculta e não afetam timers nem a gravação do jogo.
- O tema inicial continua sendo `light`; a escolha explícita continua persistida localmente.
- Avatar é identidade da conta, fora de `TriviaSession`: quando existir, aparece no acesso à conta e nos contextos compartilhados; sem foto ou em falha de rede, a interface usa iniciais.

## Preparação
- A preparação tem dois passos, primeiro os times e depois os filmes. Ela aparece quando a partida não tem times ou quando ainda não teve jogadas e falta algo (menos de dois times, time sem jogador ou nenhuma pergunta).
- Uma partida que já teve jogadas nunca volta sozinha para a preparação.
- `Começar partida` exige dois times, todos com jogadores. Filmes e perguntas podem ser colocados depois, com a partida aberta; até a primeira jogada, recarregar sem nenhuma pergunta volta ao passo dos filmes.
- Cada pergunta nova sugere dez pontos a mais que a maior do filme, e o valor pode ser trocado.
- Com PIN, as perguntas também ficam escondidas na preparação, e importar arquivo, remover filme com perguntas ou trocar o PIN exige o atual.
- Times e jogadores são guardados enquanto a pessoa digita. Um rascunho sem nenhum jogador não vira partida salva.
- As perguntas podem vir de texto colado, de um arquivo exportado ou ser escritas à mão. Os filmes de exemplo aparecem só na demonstração, nunca em uma partida nova.
- No texto colado: nome do filme, uma linha `Nível N` (N são os pontos), pergunta numerada e resposta nas linhas seguintes. Perguntas sem resposta ficam de fora e são listadas.

## Idioma
- Textos de interface, acessibilidade, confirmação, toast e erro operacional pertencem aos catálogos i18n.
- Português do Brasil é o idioma padrão e fallback enquanto espanhol e inglês não forem publicados.
- Regras de domínio não retornam frases localizadas; retornam valores estruturados para a camada de apresentação traduzir.
- Nomes de pessoas, times, filmes, perguntas e demais conteúdos criados pelo usuário são preservados no idioma em que foram escritos.
