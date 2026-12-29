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
  await expect(page.getByRole('dialog')).toContainText(/Absolute Cinema|Darth Aperol|Pipoca & Caos/)
  expect(Object.keys(await game.gameStorage())).toEqual([])
})

const twoTeams = [
  { name: 'Pipoca', players: ['Ana', 'Bia'] },
  { name: 'Guaraná', players: ['Caio'] },
]

test('partida nova: preparar, jogar, sair e continuar @celular', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await expect(game.startButton()).toBeDisabled()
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
  await expect(page.getByLabel('Nome do time 1')).toHaveValue('Pipoca')
  await expect(page.getByRole('button', { name: 'Remover Caio' })).toBeVisible()
  await expect(game.startButton()).toBeDisabled()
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
  await expect(game.startButton()).toBeVisible()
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
  await expect(page.locator('body')).toContainText(/Começar partida|Continuar/)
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
