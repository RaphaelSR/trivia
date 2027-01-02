import { expect, test } from './support/test'

for (const pace of ['soft', 'bold'] as const) {
  test.describe(`ritmo ${pace}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('trivia-pace', value), pace)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    })

    test('conta os pontos antes de passar a vez @celular', async ({ game, page }) => {
      // Relógio na mão: em máquina lenta, o instante entre os pontos e a vez passaria sem ser visto.
      await page.clock.install()
      await game.openDemo()
      const first = await game.activePlayer()
      const points = await game.openCard()
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000))
      await game.applyOutcome('Errou')
      await page.clock.runFor(pace === 'bold' ? 700 : 100)
      await expect(page.getByTestId('score-gain')).toHaveCount(2)
      expect(await game.activePlayer()).toBe(first)
      await page.clock.runFor(2_000)
      await expect(page.getByTestId('active-player')).not.toHaveText(first)
      await expect(page.getByTestId('score-gain')).toHaveCount(0)
      expect(await game.score('Darth Aperol')).toBe(Math.round(points / 2))
      expect(await game.score('Pipoca & Caos')).toBe(Math.round(points / 2))
    })

    test('quem tem pressa abre a próxima carta sem esperar, e desfazer volta tudo', async ({ game, page }) => {
      await game.openDemo()
      const first = await game.activePlayer()
      await game.openCard()
      await game.applyOutcome('Acertou')
      await game.undo()
      expect(await game.activePlayer()).toBe(first)
      expect(await game.score('Absolute Cinema')).toBe(0)
      await expect(page.getByTestId('score-gain')).toHaveCount(0)

      const points = await game.openCard()
      await game.applyOutcome('Acertou')
      await game.openCard()
      await page.getByRole('button', { name: 'Voltar ao quadro' }).click()
      expect(await game.score('Absolute Cinema')).toBe(points)
      expect(await game.activePlayer()).not.toBe(first)
    })

    test('sorteio abre uma carta só, e o menu cancela o que está correndo', async ({ game, page }) => {
      await game.openDemo()
      await game.drawRandomCard()
      await expect(page.locator('.board-card[data-lit]')).toHaveCount(1)
      await page.getByRole('button', { name: 'Menu', exact: true }).click()
      await page.waitForTimeout(2_500)
      await expect(page.getByTestId('question-text')).toHaveCount(0)
      await page.keyboard.press('Escape')

      await game.drawRandomCard()
      await expect(page.getByTestId('question-text')).toBeVisible()
      await expect(page.locator('.board-card[data-state="active"]')).toHaveCount(1)
    })

    test('com pontos escondidos, nenhum ganho aparece no topo', async ({ game, page }) => {
      await game.openDemo()
      await page.getByRole('button', { name: 'Esconder pontos' }).click()
      const first = await game.activePlayer()
      await game.openCard()
      await game.applyOutcome('Acertou')
      await expect(page.getByTestId('active-player')).not.toHaveText(first)
      await expect(page.getByTestId('score-gain')).toHaveCount(0)
    })
  })
}

test('placar final: dá para recusar, jogar mímica e só então confirmar', async ({ game, page }) => {
  await game.openDemo({ questions: 9 })
  for (let index = 0; index < 9; index += 1) await game.answerCard()
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await page.getByRole('button', { name: 'Agora não' }).click()
  await expect(page.getByRole('region', { name: /Campeão|Empate/ })).toHaveCount(0)

  const before = await game.score('Absolute Cinema')
  await page.getByRole('button', { name: 'Mímica', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Todos/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  const after = await game.score('Absolute Cinema')
  expect(after).toBeGreaterThan(before)

  await game.showFinalScore()
  await expect(page.getByRole('dialog')).toContainText(String(after))
})
