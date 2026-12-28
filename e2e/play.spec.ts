import path from 'node:path'
import { expect, test } from './support/test'

const libraryFile = path.resolve('src/__tests__/fixtures/legacy-library-export.json')

test('demo: da tela inicial até a primeira resposta @celular', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Abrir demo' }).click()
  await expect(page).toHaveURL(/\/control\?mode=demo/)
  await game.availableCards().first().waitFor()

  await game.openCard()
  await game.revealQuestionAndAnswer()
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

  await game.answerCard('Sem pontos')
  expect(await scores()).toEqual([full + missed, half + missed, 0])
  await expect(game.answeredCards()).toHaveCount(4)
})

test('demo: vai até o fim, mostra o resultado e não grava a partida', async ({ game, page }) => {
  await game.openDemo({ questions: 9 })
  for (let index = 0; index < 9; index += 1) await game.answerCard()
  await expect(page.getByText('Ver ranking final')).toBeVisible()
  expect(Object.keys(await game.gameStorage())).toEqual([])
})

test('partida nova: times, perguntas, recarregar e continuar', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams([
    { name: 'Pipoca', players: ['Ana', 'Bia'] },
    { name: 'Guaraná', players: ['Caio'] },
  ])
  // A Biblioteca abre sozinha ao terminar o assistente.
  await game.importLibrary(libraryFile)
  await page.getByRole('button', { name: 'Fechar', exact: true }).first().click()
  await expect(game.availableCards()).toHaveCount(3)

  const points = await game.answerCard()
  expect(await game.score('Pipoca')).toBe(points)
  await page.reload()
  await game.continueSavedGame()
  expect(await game.score('Pipoca')).toBe(points)
  await expect(game.answeredCards()).toHaveCount(1)
})

const twoTeams = [
  { name: 'Pipoca', players: ['Ana', 'Bia'] },
  { name: 'Guaraná', players: ['Caio'] },
]

test('sair guarda a última jogada e volta ao início @celular', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importLibrary(libraryFile)
  await page.getByRole('button', { name: 'Fechar', exact: true }).first().click()
  const points = await game.answerCard()
  await game.exit()
  await expect(page).toHaveURL('/')

  await game.openGame()
  await game.continueSavedGame()
  await expect(game.answeredCards()).toHaveCount(1)
  expect((await game.activeRecord())?.session.teams[0].score).toBe(points)
})

test('configuração inicial não apaga times e pontos de uma partida em andamento', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams(twoTeams)
  await game.importLibrary(libraryFile)
  await page.getByRole('button', { name: 'Fechar', exact: true }).first().click()
  const points = await game.answerCard()

  await game.openInitialSetup()
  await expect(page.getByRole('button', { name: 'Finalizar' })).toBeHidden()
  await expect(page.locator('input[value="Pipoca"]')).toBeVisible()
  await page.keyboard.press('Escape')
  expect(await game.score('Pipoca')).toBe(points)
})

test('sortear pergunta funciona no computador', async ({ game, page }) => {
  await game.openDemo()
  await game.drawRandomCard()
  await expect(page.getByRole('button', { name: 'Revelar pergunta' })).toBeVisible()
})

test('registro corrompido não derruba o jogo nem é perdido', async ({ game, page }) => {
  await game.seedStorage({ 'trivia-active-session': '{"metadata":{"id":"x"},"session":{"id":"x"' })
  await game.openGame()
  await expect(page.locator('body')).toContainText(/Configure a partida|Continuar/)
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
