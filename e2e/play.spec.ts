import path from 'node:path'
import { expect, test } from './support/test'

const libraryFile = path.resolve('src/__tests__/fixtures/legacy-library-export.json')

test('demo: da tela inicial até a primeira resposta @celular', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Experimentar com exemplo' }).click()
  await expect(page).toHaveURL(/\/control\?mode=demo/)
  await game.availableCards().first().waitFor()

  await game.openCard()
  await game.revealAnswer()
  await game.applyOutcome('Acertou')
  await expect(game.answeredCards()).toHaveCount(1)
})

test('demo: pontos cheios, parciais, erro e anulação', async ({ game }) => {
  await game.openDemo()
  const teams = ['Absolute Cinema', 'Darth Aperol', 'Pipoca & Caos']
  const scores = async () => Promise.all(teams.map((team) => game.score(team)))
  expect(await scores()).toEqual([0, 0, 0])
  const first = await game.activePlayer()

  const full = await game.answerCard('Acertou')
  expect(await scores()).toEqual([full, 0, 0])
  expect(await game.activePlayer()).not.toBe(first)

  const half = Math.round(await game.answerCard('Parcial') / 2)
  expect(await scores()).toEqual([full, half, 0])

  const missed = Math.round(await game.answerCard('Errou') / 2)
  expect(await scores()).toEqual([full + missed, half + missed, 0])

  await game.answerCard('Anular')
  expect(await scores()).toEqual([full + missed, half + missed, 0])
  await expect(game.answeredCards()).toHaveCount(4)
})

test('demo: vai até o fim, mostra o resultado e não grava a partida', async ({ game, page }) => {
  await game.openDemo({ questions: 9 })
  for (let index = 0; index < 9; index += 1) await game.answerCard()
  await expect(page.getByText('Perguntas encerradas')).toBeVisible()
  // Mais que o segundo em que o resultado antes abria sozinho.
  await page.waitForTimeout(1_500)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await game.showFinalScore()
  await expect(page.getByRole('region', { name: /Campeão|Empate/ })).toContainText(/Absolute Cinema|Darth Aperol|Pipoca & Caos/)
  expect(Object.keys(await game.gameStorage())).toEqual([])
})

const twoTeams = [
  { name: 'Pipoca', players: ['Ana', 'Bia'] },
  { name: 'Guaraná', players: ['Caio'] },
]

test('partida nova: preparar, jogar, sair e continuar @celular', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await expect(game.nextButton()).toBeDisabled()
  // Os filmes de exemplo são só da demonstração.
  await expect(page.getByText('Princesa Mononoke')).toHaveCount(0)
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  await expect(game.availableCards()).toHaveCount(3)
  expect(await game.activePlayer()).toBe('Ana')

  const points = await game.answerCard()
  expect(await game.score('Pipoca')).toBe(points)
  await game.exit()
  await expect(page).toHaveURL('/')
  expect((await game.activeRecord())?.session.teams[0].score).toBe(points)

  await page.getByRole('link', { name: /^Continuar/ }).click()
  await expect(game.answeredCards()).toHaveCount(1)
  expect(await game.score('Pipoca')).toBe(points)
  expect(await game.activePlayer()).toBe('Caio')
  await page.reload()
  await expect(game.answeredCards()).toHaveCount(1)
})

test('recarregar no meio da preparação não perde os times', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await page.waitForTimeout(1_300)
  await page.reload()
  await expect(game.startButton()).toBeEnabled()
  await page.getByRole('button', { name: 'Voltar aos times' }).click()
  await expect(page.getByLabel('Nome do time 1')).toHaveValue('Pipoca')
  await expect(page.getByRole('button', { name: 'Remover Caio' })).toBeVisible()
})

test('filmes com perguntas e pontos na hora, e outras depois de começar @celular', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.nextButton().click()
  const film = page.getByLabel('Nome do filme', { exact: true })
  for (const name of ['Duna', 'O Bom, o Mau e o Feio']) {
    await film.fill(name)
    await film.press('Enter')
  }
  await page.getByRole('button', { name: 'Adicionar perguntas em Duna' }).click()
  await page.keyboard.type('Que planeta é esse?')
  await page.getByLabel('Resposta').fill('Arrakis')
  await page.getByLabel('Pontos').fill('15')
  await page.getByRole('button', { name: 'Adicionar pergunta', exact: true }).click()
  await expect(page.getByLabel('Pontos').last()).toHaveValue('25')
  await game.startButton().click()
  await expect(game.availableCards()).toHaveCount(2)

  await page.getByRole('button', { name: 'Adicionar perguntas em O Bom, o Mau e o Feio' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Adicionar pergunta', exact: true }).click()
  await page.keyboard.type('Quem dirigiu?')
  await page.keyboard.press('Escape')
  await expect(game.availableCards()).toHaveCount(3)
  expect(await game.activePlayer()).toBe('Ana')
  await page.getByRole('button', { name: 'Duna, 15 pontos' }).click()
  await expect(page.getByTestId('question-text')).toHaveText('Que planeta é esse?')
})

test('começa sem perguntas e o PIN esconde as que já existem na preparação', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.nextButton().click()
  await page.getByText('Proteger perguntas com PIN').click()
  await page.getByLabel('Proteger perguntas com PIN').fill('4321')
  await game.startButton().click()
  await expect(page.getByText('Esta partida ainda não tem perguntas.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sortear pergunta' })).toBeDisabled()
  await page.waitForTimeout(1_300)
  await page.reload()
  const film = page.getByLabel('Nome do filme', { exact: true })
  await film.fill('Duna')
  await film.press('Enter')
  await page.getByRole('button', { name: 'Adicionar perguntas em Duna' }).click()
  await expect(page.getByRole('dialog').getByLabel('Digite o PIN')).toBeVisible()
  await expect(page.getByLabel('Resposta')).toHaveCount(0)
})

test('nova partida guarda a anterior e não traz os times dela', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  await game.answerCard()
  const first = (await game.activeRecord())!.session.id
  await game.exit()

  await page.getByRole('link', { name: 'Nova partida' }).click()
  await expect(page.getByLabel('Nome do time 1')).toHaveValue('Time 1')
  await expect(page.getByRole('button', { name: 'Remover Ana' })).toHaveCount(0)
  // Recarregar a preparação não cria mais uma partida.
  const second = (await game.activeRecord())!.session.id
  await page.reload()
  await expect(game.nextButton()).toBeVisible()
  expect((await game.activeRecord())!.session.id).toBe(second)
  expect(second).not.toBe(first)
  expect(Object.keys(await game.gameStorage())).toContain(`trivia-session-${first}`)

  // Tocar em "Nova partida" sem querer não esconde a que estava em andamento.
  await page.getByRole('button', { name: 'Voltar ao início' }).click()
  await page.getByRole('link', { name: /^Continuar/ }).click()
  await expect(game.answeredCards()).toHaveCount(1)
  expect((await game.activeRecord())!.session.id).toBe(first)
})

test('sair logo depois de editar já oferece continuar', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await page.getByRole('button', { name: 'Voltar ao início' }).click()
  await expect(page.getByRole('link', { name: /^Continuar/ })).toBeVisible()
})

test('importar o mesmo arquivo no meio da partida não reabre cartas', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  await game.answerCard()
  const total = await page.locator('.board-card').count()
  await game.openMenu('Filmes e perguntas')
  await page.locator('input[type="file"]').setInputFiles(libraryFile)
  await page.getByRole('button', { name: 'Adicionar ao quadro' }).click()
  await expect(page.getByText(/^Importação concluída/).last()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(game.answeredCards()).toHaveCount(1)
  await expect(page.locator('.board-card')).toHaveCount(total)
})

test('times do exemplo não vazam para a partida nova', async ({ game, page }) => {
  await game.openDemo()
  await game.exit()
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await expect(page.getByLabel('Nome do time 1')).toHaveValue('Time 1')
})

test('desfazer volta uma jogada por vez, mesmo depois de recarregar', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  const first = await game.answerCard()
  await game.answerCard('Errou')
  await page.reload()
  await expect(game.answeredCards()).toHaveCount(2)

  await game.undo()
  await expect(game.answeredCards()).toHaveCount(1)
  expect(await game.score('Pipoca')).toBe(first)
  expect(await game.activePlayer()).toBe('Caio')
  await game.undo()
  await expect(game.answeredCards()).toHaveCount(0)
  expect(await game.score('Pipoca')).toBe(0)
  expect(await game.activePlayer()).toBe('Ana')
})

test('jogar de novo reabre as cartas; janelas não ficam cobertas pelo aviso @celular', async ({ game, page }) => {
  await game.openDemo({ questions: 9 })
  await game.answerCard()
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(1)
  await game.openMenu('Zerar partida')
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
  await page.getByLabel(/Quero apagar/).check()
  await page.getByRole('button', { name: 'Zerar partida' }).click()
  await expect(game.availableCards()).toHaveCount(9)
  expect(await game.score('Absolute Cinema')).toBe(0)
})

test('mímica pontua em um toque e continua da vez certa ao reabrir @celular', async ({ game, page }) => {
  await game.openDemo()
  const name = () => page.getByTestId('mimica-active-participant').innerText()
  await page.getByRole('button', { name: /Mímica/ }).click()
  const first = await name()
  await page.getByRole('button', { name: /^Acertou/ }).click()
  await expect(page.getByTestId('mimica-active-participant')).not.toHaveText(first)
  const second = await name()
  await page.keyboard.press('Escape')
  expect(await game.score('Absolute Cinema')).toBe(50)
  await page.getByRole('button', { name: /Mímica/ }).click()
  expect(await name()).toBe(second)
})

test('sortear pergunta funciona no computador', async ({ game, page }) => {
  await game.openDemo()
  await game.drawRandomCard()
  await expect(page.getByTestId('question-text')).toBeVisible()
})

test('registro corrompido não derruba o jogo nem é perdido', async ({ game, page }) => {
  await game.seedStorage({ 'trivia-active-session': '{"metadata":{"id":"x"},"session":{"id":"x"' })
  await game.openGame()
  await expect(page.locator('body')).toContainText(/Escolher filmes|Continuar/)
  const saved = await page.evaluate(() => localStorage.getItem('trivia-unreadable-trivia-active-session'))
  expect(saved).toContain('"id":"x"')
})

test('erro inesperado mostra uma saída em vez de tela branca', async ({ game, page }) => {
  // Um texto que virou objeto quebra a tela de escolha.
  const title = { inesperado: true }
  await game.seedStorage({
    'trivia-active-session': {
      metadata: { id: 'x', name: title, createdAt: '2026-01-01T00:00:00.000Z', lastModified: '2026-01-01T00:00:00.000Z', mode: 'offline' },
      session: { id: 'x', title, scheduledAt: '2026-01-01T00:00:00.000Z', teams: [], participants: [], turnSequence: [], board: [{ id: 'f', filmId: 'f', film: title, tiles: [{ id: 'q', film: title, points: 10, state: 'available', question: 'Q', answer: 'A' }] }] },
    },
  })
  await game.openGame()
  await expect(page.getByRole('heading', { name: 'Algo deu errado' })).toBeVisible()
  await page.getByRole('button', { name: 'Ir para o início' }).click()
  await expect(page).toHaveURL('/')
})

test('duplo clique em sortear abre a carta sem pontuar', async ({ game, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await game.openDemo()
  await page.getByRole('button', { name: 'Sortear pergunta' }).dblclick()
  await expect(page.getByTestId('question-text')).toBeVisible()
  await expect(game.answeredCards()).toHaveCount(0)
})

test('desfazer depois de recarregar volta uma jogada por vez, com mímica anulada e jogo longo', async ({ game, page }) => {
  test.slow()
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  const points = await game.answerCard()
  await page.getByRole('button', { name: /Mímica/ }).click()
  await page.getByRole('button', { name: /^Anular/ }).click()
  await page.keyboard.press('Escape')
  await page.reload()
  await game.undo()
  await expect(page.getByText('Jogada desfeita.')).toBeVisible()
  await expect(game.answeredCards()).toHaveCount(1)
  expect(await game.score('Pipoca')).toBe(points)
  await game.undo()
  await expect(game.answeredCards()).toHaveCount(0)

  // Vinte mímicas: o Desfazer não pode parar no meio do caminho.
  await page.getByRole('button', { name: /Mímica/ }).click()
  for (let move = 1; move <= 20; move += 1) {
    await page.getByRole('button', { name: /^Acertou/ }).click()
    await expect.poll(async () => (await game.activeRecord())!.session.mimicaScores?.length).toBe(move)
    await page.waitForTimeout(710)
  }
  await page.keyboard.press('Escape')
  await page.reload()
  for (let move = 19; move >= 0; move -= 1) {
    await game.undo()
    await expect.poll(async () => (await game.activeRecord())!.session.mimicaScores?.length).toBe(move)
  }
})

test('jogar de novo guarda a partida encerrada e abre outra', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  const total = await game.availableCards().count()
  for (let card = 0; card < total; card += 1) await game.answerCard()
  const finished = (await game.activeRecord())!.session
  await game.openMenu('Zerar partida')
  await page.getByRole('checkbox').last().check()
  await page.getByRole('dialog').getByRole('button', { name: /^Zerar/ }).click()
  await expect(game.availableCards()).toHaveCount(total)
  expect((await game.activeRecord())!.session.id).not.toBe(finished.id)
  const kept = JSON.parse((await game.gameStorage())[`trivia-session-${finished.id}`])
  expect(kept.session.teams).toEqual(finished.teams)
})

test('tocar em Nova partida muitas vezes não apaga as partidas guardadas', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  await game.answerCard()
  await page.evaluate(() => {
    const record = JSON.parse(localStorage.getItem('trivia-active-session')!)
    const history = Array.from({ length: 20 }, (_, index) => ({ ...record.metadata, id: `antiga-${index}` }))
    history.forEach((metadata) => localStorage.setItem(`trivia-session-${metadata.id}`, JSON.stringify({ metadata, session: { ...record.session, id: metadata.id } })))
    localStorage.setItem('trivia-session-history', JSON.stringify(history))
    localStorage.removeItem(`trivia-session-${record.metadata.id}`)
    localStorage.setItem('trivia-active-session', localStorage.getItem('trivia-session-antiga-0')!)
  })
  for (let visit = 0; visit < 4; visit += 1) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Nova partida' }).or(page.getByRole('link', { name: 'Nova partida' })).first().click()
    await expect(page.getByRole('button', { name: /time/i }).first()).toBeVisible()
  }
  const keys = Object.keys(await game.gameStorage()).filter((key) => key.startsWith('trivia-session-antiga-'))
  expect(keys).toHaveLength(20)
})

test('sem espaço no navegador, avisa que não salvou', async ({ game, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('trivia-')) throw new DOMException('cheio', 'QuotaExceededError')
      write.call(this, key, value)
    }
  })
  await game.answerCard()
  await expect(page.getByText('As últimas jogadas não foram salvas neste navegador.')).toBeVisible()
  await expect(page.getByText('As últimas jogadas não foram salvas', { exact: true })).toBeVisible()
})

test('ponto de retorno estragado ou armazenamento bloqueado não derrubam a tela', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importQuestions(libraryFile)
  await game.startButton().click()
  await game.answerCard()
  const { id } = (await game.activeRecord())!.session
  for (const broken of ['null', '[null]']) {
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`trivia-checkpoints-${id}`, broken])
    await page.reload()
    await game.answeredCards().first().waitFor()
    await game.answerCard()
  }
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('bloqueado', 'SecurityError') } })
  })
  await page.goto('/')
  await expect(page.getByRole('heading').first()).toBeVisible()
})

test('placar escondido: o aviso confirma a jogada sem contar os pontos', async ({ game, page }) => {
  await game.openDemo()
  await page.getByRole('button', { name: 'Esconder pontos' }).click()
  await game.answerCard()
  await expect(page.getByText('Jogada registrada')).toBeVisible()
  await expect(page.getByText(/^\+\d+ para/)).toHaveCount(0)
})

test('preparação: apagar o último jogador fica guardado', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams([{ name: 'Pipoca', players: ['Ana'] }])
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Remover Ana' }).click()
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByLabel('Nome do time 1')).toHaveValue('Pipoca')
  await expect(page.getByText('Ana', { exact: true })).toHaveCount(0)
})
