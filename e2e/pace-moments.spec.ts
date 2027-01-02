import type { Page } from '@playwright/test'
import { expect, test } from './support/test'
import type { GamePage } from './support/game-page'

/** Animações do ritmo que começaram desde que a página abriu, no CSS e no código. */
const watchPace = (page: Page) => page.addInitScript(() => {
  const seen: string[] = []
  Object.assign(window, { paceSeen: seen })
  window.addEventListener('animationstart', (event) => {
    if (event.animationName.startsWith('pace-')) seen.push(event.animationName)
  }, true)
  const animate = Element.prototype.animate
  Element.prototype.animate = function (...args) {
    seen.push('pace-travel')
    return animate.apply(this, args)
  }
})
const paceSeen = (page: Page) => page.evaluate(() => (window as unknown as { paceSeen: string[] }).paceSeen)
const paceRunning = (page: Page) => page.evaluate(() => document.getAnimations().filter((animation) => (
  ('animationName' in animation ? String(animation.animationName) : animation.id).startsWith('pace-') && animation.playState === 'running'
)).length)

const startGame = async (game: GamePage, page: Page) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await game.setupTeams([{ name: 'Pipoca', players: ['Ana'] }, { name: 'Guaraná', players: ['Bia'] }])
  await game.nextButton().click()
  await page.getByRole('button', { name: 'Colar texto' }).click()
  await page.getByLabel('Colar perguntas').last().fill('Duna\nNível 10\n1. Qual é o planeta?\nArrakis')
  await page.getByRole('button', { name: 'Adicionar ao quadro' }).click()
  await game.startButton().click()
}
const runOut = async (page: Page) => {
  await page.getByTitle('Mudar o tempo').click()
  await page.getByLabel('Mudar o tempo').fill('0:01')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Iniciar tempo' }).click()
  await expect(page.getByTitle('Mudar o tempo')).toHaveText('Tempo!')
}

for (const pace of ['soft', 'bold'] as const) {
  test.describe(`momentos no ritmo ${pace}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('trivia-pace', value), pace)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await watchPace(page)
    })

    test('a cortina do começo não segura quem já quer jogar @celular', async ({ game, page }) => {
      await startGame(game, page)
      // Sem esperar: a carta está atrás da cortina e vale o primeiro toque.
      await game.availableCards().first().click({ force: true })
      await expect(page.getByTestId('question-text')).toHaveText('Qual é o planeta?')
      expect(await paceSeen(page)).toContain('pace-curtain')
    })

    test('o tempo acaba à vista de todos sem travar a pontuação @celular', async ({ game, page }) => {
      await game.openDemo()
      const points = await game.openCard()
      await runOut(page)
      await expect(page.getByTestId('time-over')).toHaveCount(1)
      await page.getByRole('button', { name: /^Acertou/ }).click()
      await expect.poll(() => game.score('Absolute Cinema')).toBe(points)
    })

    test('um toque encerra o movimento e a resposta fica @celular', async ({ game, page }) => {
      await game.openDemo()
      await game.openCard()
      await game.revealAnswer()
      await page.getByTestId('question-text').dispatchEvent('pointerdown')
      expect(await paceRunning(page)).toBe(0)
      await expect(page.getByTestId('answer-text')).toBeVisible()
    })

    test('no resultado, um toque mostra logo o campeão e os pontos inteiros @celular', async ({ game, page }) => {
      await game.openDemo({ questions: 9 })
      for (let index = 0; index < 9; index += 1) await game.answerCard()
      const best = Math.max(...await page.getByTestId('score-value').allInnerTexts().then((all) => all.map(Number)))
      await game.showFinalScore()
      const champion = page.getByRole('region', { name: /Campeão|Empate/ })
      await champion.dispatchEvent('pointerdown')
      await expect(champion).toContainText(`${best} pontos`, { timeout: 700 })
      await expect(champion.getByRole('heading').first()).toBeVisible()
    })
  })
}

for (const [name, pace, reducedMotion] of [['ritmo de antes', 'off', 'no-preference'], ['menos movimento', 'bold', 'reduce']] as const) {
  test(`${name}: nenhum movimento do ritmo na partida inteira`, async ({ game, page }) => {
    await page.addInitScript((value) => localStorage.setItem('trivia-pace', value), pace)
    await page.emulateMedia({ reducedMotion })
    await watchPace(page)
    await startGame(game, page)
    await game.openCard()
    await runOut(page)
    await expect(page.getByTestId('timer-bar')).toHaveCount(0)
    await expect(page.getByTestId('time-over')).toHaveCount(0)
    await game.revealAnswer()
    await game.applyOutcome('Acertou')
    await game.showFinalScore()
    await expect(page.getByRole('region', { name: 'Campeão' })).toContainText('10 pontos')
    expect(await paceSeen(page)).toEqual([])
  })
}
