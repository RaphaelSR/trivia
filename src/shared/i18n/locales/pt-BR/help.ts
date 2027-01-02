/** Cada assunto diz para que serve (text) e como fazer (steps, um passo por linha). */
export const help = {
  title: 'Ajuda',
  search: 'Buscar na ajuda',
  nothing: 'Nada encontrado. Tente outra palavra.',
  back: 'Todos os assuntos',
  promo: {
    open: 'Ver como funciona',
    title: 'Como funciona',
    video: 'Vídeo sem som de uma partida completa, com legendas na tela',
    chapters: 'Partes do vídeo',
    failed: 'O vídeo não abriu. Confira a internet e tente de novo.',
    chapter: {
      setup: 'Times',
      films: 'Filmes e perguntas',
      question: 'Jogar',
      remote: 'Celular',
      mimica: 'Mímica',
      audience: 'Turma',
      extras: 'Mais opções',
      bet: 'Aposta final',
      final: 'Placar final',
      themes: 'Temas',
    },
  },
  hasVideo: 'com vídeo',
  video: 'Vídeo: {{title}}',
  groups: {
    prepare: 'Preparar',
    play: 'Jogar',
    order: 'Vez e ordem',
    fix: 'Corrigir',
    save: 'Salvar e compartilhar',
    look: 'Tela e som',
  },
  topics: {
    setup: {
      title: 'Criar uma partida',
      text: 'Primeiro os times, depois os filmes. As perguntas podem entrar na hora ou durante a partida. Para conhecer o jogo antes, use Experimentar com exemplo na tela inicial.',
      steps: 'Na tela inicial, toque em Nova partida.\nDê nome aos times e digite cada jogador, apertando Enter. Dá para colar vários nomes separados por vírgula.\nToque em Escolher filmes e digite cada filme, apertando Enter.\nEm cada filme, toque em Perguntas para escrever pergunta, resposta e pontos. Se preferir, deixe para depois.\nToque em Começar partida.',
    },
    drawTeams: {
      title: 'Sortear os times',
      text: 'Digite todo mundo em uma lista só e o jogo divide de forma equilibrada. Vale até a primeira jogada.',
      steps: 'Na preparação, toque em Sortear times.\nEscreva os nomes e escolha quantos times.\nToque em Sortear. Não gostou? Sortear de novo.\nToque em Usar estes times.',
    },
    questions: {
      title: 'Usar suas próprias perguntas',
      text: 'Cole um texto, abra um arquivo exportado pelo Trivia ou escreva uma por uma. Também dá para mudar perguntas no meio da partida: as cartas já jogadas ficam como estão.',
      steps: 'Na preparação, em Filmes, toque em Colar texto.\nEscreva o nome do filme e, embaixo, o nível, que vira os pontos. Exemplo: Nível 10.\nEscreva a pergunta com número e a resposta na linha de baixo.\nConfira a prévia e toque em Adicionar ao quadro.\nDurante o jogo, use Menu, Filmes e perguntas. Lá também dá para exportar e usar em outra partida.',
    },
    ideas: {
      title: 'Pedir ideias de perguntas a uma IA',
      text: 'O Trivia monta um pedido pronto para a IA que você já usa. Ele não envia nada e não cobra nada: você copia, cola lá e traz a resposta de volta. A IA pode inventar, então confira cada pergunta.',
      steps: 'Na preparação, em Filmes, toque em Colar texto e abra Pedir ideias a uma IA.\nConfira os filmes, os pontos e quantas perguntas quer por nível.\nToque em Copiar pedido e cole na sua IA.\nCopie a resposta e cole no campo de texto.\nAbra cada filme na lista, desmarque o que não servir e use a seta ao lado para pesquisar na Wikipédia.\nToque em Adicionar ao quadro.',
    },
    pin: {
      title: 'Esconder as respostas com PIN',
      text: 'Com um PIN, só quem sabe o número abre Filmes e perguntas. Bom para quem organiza e não quer que vejam as respostas antes da hora.',
      steps: 'Na preparação, em Filmes, abra Proteger perguntas com PIN.\nEscolha um número e guarde com você.\nCriar outra partida apaga o PIN.',
    },
    question: {
      title: 'Como se joga',
      text: 'Quem está na vez escolhe uma carta. A partida acaba quando todas forem abertas.',
      steps: 'Toque na carta escolhida ou em Sortear pergunta.\nLeia em voz alta e ligue o tempo, se quiser. Toque no tempo para mudar os segundos.\nToque em Mostrar resposta.\nDiga como foi: Acertou, Parcial, Errou ou Anular. A vez passa sozinha.',
    },
    score: {
      title: 'Quanto vale cada resposta',
      text: 'Acertou: valor cheio da carta.\nParcial: metade.\nErrou: metade para cada um dos outros times.\nAnular: ninguém pontua.',
      steps: '',
    },
    rules: {
      title: 'Regras e bônus do sorteio',
      text: 'Mostre as regras na TV para todo mundo começar sabendo. Se quiser, dê pontos a mais para quem acertar uma carta sorteada. O bônus começa desligado.',
      steps: 'Na preparação, em Filmes, veja a parte Regras. Durante o jogo, abra Menu, Regras do jogo.\nEm Bônus do sorteio, escolha quantos pontos a mais.\nAo sortear, o bônus aparece no alto da pergunta e já entra em Acertou.\nNão quer dar o bônus naquela carta? Toque nele para tirar.',
    },
    double: {
      title: 'Cartas em dobro',
      text: 'Esconda de uma a cinco cartas que valem o dobro. O jogo escolhe quais e não conta a ninguém, nem a quem conduz. Começa desligado.',
      steps: 'Na preparação, em Filmes, veja a parte Regras. Durante o jogo, abra Menu, Regras do jogo.\nEm Cartas em dobro, escolha quantas.\nAo abrir uma delas, o aviso aparece no alto e o dobro já entra em Acertou. Parcial e erro seguem o valor da carta.\nNão quer valer desta vez? Toque no aviso para tirar.\nAo jogar de novo, as cartas mudam.',
    },
    bet: {
      title: 'Aposta final',
      text: 'Uma última pergunta para todos os times ao mesmo tempo. Cada um aposta antes de ver. Serve para virar o jogo no fim, e é sempre opcional.',
      steps: 'Abra Menu, Aposta final.\nEscolha o filme: entra a carta mais valiosa que sobrou. Sem carta? Use Pergunta em voz alta.\nCada time escreve a aposta em um papel. Mostrem juntos e anote na tela.\nVeja a pergunta, ouça as respostas e toque em Acertou ou Errou em cada time.\nToque em Fechar aposta. Quem acertou ganha o que apostou, quem errou perde, e ninguém fica abaixo de zero. Dá para desfazer.',
    },
    split: {
      title: 'Dividir os pontos',
      text: 'Para quando dois times acertaram juntos ou você quer dar um valor diferente.',
      steps: 'Com a carta aberta, toque em Dividir pontos.\nEscreva quanto cada time ganha.\nSe quiser, escolha o jogador que leva o crédito.\nToque em Dar pontos.',
    },
    mimica: {
      title: 'Jogar mímica',
      text: 'Use antes, durante ou depois das perguntas. A mímica tem ordem própria e não mexe na vez das perguntas. Os pontos entram no mesmo placar.',
      steps: 'Toque em Mímica.\nEscolha quanto vale.\nNo fim da cena, toque no resultado. Outro time acertou? Use Outro time levou.\nEm Ordem, escolha entre alternar os times ou embaralhar.',
    },
    roulette: {
      title: 'Roleta de filmes',
      text: 'Sorteia o que o grupo vai assistir. Não muda o quadro nem os pontos.',
      steps: 'Abra Menu, Roleta de filmes.\nAdicione os filmes e, se quiser, quem indicou cada um.\nEscolha quantos sortear e toque em Girar.',
    },
    scoreboard: {
      title: 'Placar e fim da partida',
      text: 'Os pontos de cada time ficam sempre no topo. O placar final só aparece quando você quiser, antes ou depois da mímica.',
      steps: 'Toque nos times, no topo, para abrir o placar.\nPara encerrar, toque em Ver resultado ou abra Menu, Placar final, e confirme.\nToque em um jogador para ver de onde vieram os pontos dele.\nQuer suspense? Toque no olho para esconder os pontos.',
    },
    orderHow: {
      title: 'Como a ordem é decidida',
      text: 'Os times se alternam, e dentro de cada time joga quem ainda jogou menos. Em times menores, a mesma pessoa joga mais vezes. No topo aparecem quem está na vez e quem vem depois.',
      steps: 'Toque em quem está na vez para ver a ordem inteira.\nPassar a vez pula só a jogada atual.\nRefazer a ordem volta a alternar os times daqui para a frente.',
    },
    orderEdit: {
      title: 'Mudar a ordem das jogadas',
      text: 'Quem está com o jogo aberto pode trocar qualquer jogada que ainda não aconteceu. Nada muda antes de você confirmar, e os pontos ficam como estão.',
      steps: 'Toque em quem está na vez e depois em Editar ordem.\nTroque o nome em uma linha para mudar quem joga. A primeira linha é quem joga agora.\nUse as setas para adiantar ou atrasar uma jogada, e o X para tirar.\nPara encaixar alguém, escolha o jogador e toque em Joga em seguida.\nToque em Salvar ordem e confirme.',
    },
    playerLeft: {
      title: 'Alguém saiu no meio do jogo',
      text: 'Se a pessoa pode voltar, tire só das próximas jogadas. Alguém do mesmo time joga no lugar, e os pontos dela continuam valendo.',
      steps: 'Toque em quem está na vez e depois em Editar ordem.\nEscolha a pessoa e toque em Tirar das próximas.\nSalve e confirme.\nSe ela voltar, troque o nome em uma das próximas jogadas.\nSaiu de vez? Remova em Menu, Times e jogadores. A ordem se ajusta sozinha.',
    },
    playerJoined: {
      title: 'Alguém chegou depois',
      text: 'Quem chega entra nas próximas jogadas do time, sem mexer no que já passou.',
      steps: 'Abra Menu, Times e jogadores.\nNo time, toque em Adicionar jogador e escreva o nome.\nToque em Salvar.\nQuer que jogue logo? Em Editar ordem, use Joga em seguida.',
    },
    undo: {
      title: 'Desfazer uma jogada',
      text: 'Volta a carta, os pontos e a vez. Serve também para a mímica e funciona depois de recarregar a página.',
      steps: 'Toque em Desfazer na barra de baixo.\nToque de novo para voltar mais uma jogada.',
    },
    versions: {
      title: 'Voltar no tempo',
      text: 'Cada jogada guarda um momento da partida. O momento atual também fica guardado, então dá para voltar atrás.',
      steps: 'Abra Menu, Voltar no tempo.\nEscolha o momento e toque em Voltar.',
    },
    reset: {
      title: 'Jogar de novo ou zerar',
      text: 'Você escolhe o que apagar: cartas, pontos, perguntas, filmes, times ou jogadores.',
      steps: 'Abra Menu, Zerar partida.\nPara repetir com as mesmas perguntas, marque Jogar de novo.\nMarque a confirmação e toque em Zerar partida.',
    },
    saved: {
      title: 'Onde a partida fica salva',
      text: 'Neste aparelho, a cada jogada, mesmo sem internet. Uma janela anônima apaga tudo ao fechar, e o exemplo não é salvo.',
      steps: 'Para continuar, abra o Trivia e toque em Continuar.\nPara abrir outra partida, use Menu, Minhas partidas. Ficam guardadas as 20 mais recentes.\nJogue em uma aba e em um aparelho por vez: dois ao mesmo tempo podem apagar jogadas um do outro.',
    },
    account: {
      title: 'Jogar com uma conta',
      text: 'A conta é opcional. Com ela, a partida aparece em outros aparelhos e as encerradas ficam no seu histórico.',
      steps: 'Toque em Entrar na tela inicial ou em Menu, Conta.\nCrie a conta com e-mail e senha e confirme pelo e-mail.\nEntre com a mesma conta no outro aparelho.',
    },
    invite: {
      title: 'Convidar jogadores',
      text: 'Cada pessoa liga o próprio nome à conta dela e vê a partida no histórico. Você precisa ter entrado na sua conta. No placar final, o botão Guardar no meu perfil abre o mesmo código.',
      steps: 'Abra Menu, Times e jogadores.\nSalve os times e toque em Convidar jogadores.\nMostre o QR Code ou envie o link.\nCada pessoa entra e escolhe o próprio nome.',
    },
    theme: {
      title: 'Mudar o tema',
      text: 'O tema muda as cores e o cenário, nunca as regras. Fica salvo neste aparelho.',
      steps: 'Abra Menu, Tema.\nEscolha um grupo, como Países, Festas ou Filmes.\nToque em um tema para ver na hora.\nCenário mexendo demais? Em Sons, mude o Movimento do cenário para Suave ou Parado.',
    },
    sounds: {
      title: 'Ligar os sons',
      text: 'Os sons começam desligados.',
      steps: 'Abra Menu, Sons.\nEscolha Só do tema ou Todos.\nAjuste o volume e toque em Testar.',
    },
    install: {
      title: 'Instalar o Trivia',
      text: 'O Trivia vira um app no celular, no tablet ou no computador, com ícone e tela cheia. Depois de aberto uma vez com internet, funciona sem ela. O controle pelo celular e a conta continuam precisando de internet.',
      steps: 'Na tela inicial do Trivia, toque em Instalar o app.\nSiga o que aparece: cada navegador instala de um jeito.\nPara usar o celular como controle, abra o app instalado, toque em Controlar pelo celular e depois em Ler código.\nNo iPhone, as partidas salvas no navegador não passam para o app. Use Entrar para levá-las pela conta.',
    },
    remote: {
      title: 'Controlar pelo celular',
      text: 'O notebook fica na TV e quem conduz joga pelo celular: abre cartas, vê a resposta antes dos outros, pontua e desfaz. Precisa de internet nos dois. O mouse continua funcionando.',
      steps: 'Abra Menu, Controlar pelo celular.\nAponte a câmera do celular para o código e abra o link. Com o Trivia instalado no celular, toque nele em Controlar pelo celular, Ler código.\nO código some da TV quando o celular entra.\nNa mímica, toque em Criar lista. As palavras ficam só no celular: mostre para quem vai fazer a cena e toque em Mostrar palavra.\nPara desligar, volte ao mesmo menu e toque em Desconectar.',
    },
    audience: {
      title: 'Abrir para a turma',
      text: 'Cada pessoa entra pelo próprio celular, sem conta, e avalia a pergunta enquanto outro time responde. Quem conduz ganha uma nota no fim. Ninguém pontua nem vê respostas por ali. Precisa de internet.',
      steps: 'Abra Menu, Abrir para a turma, e deixe o código na TV.\nCada pessoa aponta a câmera e escolhe o próprio nome.\nCom a pergunta aberta, toca em Boa pergunta, Difícil demais ou Confusa. O time que responde espera a próxima.\nA resposta continua valendo de viva voz: quem conduz decide os pontos.\nNo placar final aparecem a nota de quem conduziu e a pergunta favorita, a partir de três avaliações.',
    },
    pace: {
      title: 'Ritmo da rodada',
      text: 'Ao pontuar, o jogo mostra primeiro quem ganhou e depois de quem é a vez. Um toque pula a animação.',
      steps: 'Abra Menu, Sons.\nEm Ritmo da rodada, escolha Como antes, Discreto ou Expressivo.',
    },
    tv: {
      title: 'Jogar na TV',
      text: 'O jogo aumenta sozinho em telas grandes.',
      steps: 'Ligue o computador na TV ou espelhe a tela do celular.\nNo computador, deixe o navegador em tela cheia.\nQuem lê as perguntas controla o jogo; os outros só acompanham.',
    },
  },
} as const
