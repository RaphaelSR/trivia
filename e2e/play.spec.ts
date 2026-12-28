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
