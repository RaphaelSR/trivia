import { expect, test } from './support/test'
import type { GamePage } from './support/game-page'

const chip = (game: GamePage) => game.page.getByRole('button', { name: /^Bônus do sorteio/ })

async function setBonus(game: GamePage, clicks: number) {
  await game.openMenu('Regras do jogo')
  for (let click = 0; click < clicks; click += 1) await game.page.getByRole('button', { name: 'Aumentar bônus do sorteio' }).click()
  await game.page.keyboard.press('Escape')
  await expect(game.page.getByRole('dialog')).toHaveCount(0)
}

const points = async (game: GamePage) => Number(/\d+/.exec(await game.page.getByRole('dialog').getAttribute('aria-label').then((label) => label!.split(',').pop()!))![0])

test('sem mexer em nada, sortear vale o mesmo que escolher', async ({ game, page }) => {
  await game.openDemo()
  await game.drawRandomCard()
  await page.getByTestId('question-text').waitFor()
  const value = await points(game)
  await expect(chip(game)).toHaveCount(0)
  await game.applyOutcome('Acertou')
  await expect.poll(() => game.score('Absolute Cinema')).toBe(value)
})

test('bônus só na carta sorteada, só no acerto, e dá para tirar @celular', async ({ game, page }) => {
  await game.openDemo()
  await setBonus(game, 2)

  // Escolhida: valor da carta.
  const chosen = await game.openCard()
  await expect(chip(game)).toHaveCount(0)
  await game.applyOutcome('Acertou')
  await expect.poll(() => game.score('Absolute Cinema')).toBe(chosen)

  // Sorteada e certa: valor mais bônus. Desfazer devolve os dois.
  await page.getByRole('button', { name: /^Sortear/ }).click()
  await page.getByTestId('question-text').waitFor()
  const drawn = await points(game)
  await expect(chip(game)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Parcial/ })).toContainText(`+${Math.round(drawn / 2)}`)
  await game.applyOutcome('Acertou')
  await expect.poll(() => game.score('Darth Aperol')).toBe(drawn + 10)
  await game.undo()
  await expect.poll(() => game.score('Darth Aperol')).toBe(0)

  // Quem conduz tira o bônus desta carta.
  await page.getByRole('button', { name: /^Sortear/ }).click()
  await page.getByTestId('question-text').waitFor()
  const plain = await points(game)
  await chip(game).click()
  await game.applyOutcome('Acertou')
  await expect.poll(() => game.score('Darth Aperol')).toBe(plain)
})

test('o bônus escolhido na preparação fica salvo com a partida', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams([{ name: 'Azul', players: ['Ana'] }, { name: 'Verde', players: ['Leo'] }])
  await game.nextButton().click()
  await expect(page.getByTestId('draw-bonus')).toHaveText('Sem bônus')
  await page.getByRole('button', { name: 'Aumentar bônus do sorteio' }).click()
  await page.getByRole('button', { name: 'Ver regras do jogo' }).click()
  await expect(page.getByRole('dialog')).toContainText('Ganha mais 5 pontos')
  await page.keyboard.press('Escape')
  await game.startButton().click()
  await expect.poll(async () => (await game.activeRecord())?.session.drawBonus).toBe(5)
  // Sem perguntas ainda, recarregar volta para a preparação.
  await page.reload()
  await expect(page.getByTestId('draw-bonus')).toHaveText('+5 pontos')
})

test('pelo celular: vê, tira e devolve o bônus antes de pontuar', async ({ game, page }) => {
  await game.openDemo()
  await setBonus(game, 1)
  await game.openMenu('Controlar pelo celular')
  await expect(page.getByAltText('Código para controlar a partida pelo celular')).toBeVisible()
  const room = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('trivia-remote-room') ?? '{}') as { code?: string }).code)
  const phone = await page.context().newPage()
  await phone.setViewportSize({ width: 390, height: 664 })
  await phone.goto(`/remote#${room}`)
  await phone.getByRole('button', { name: 'Sortear' }).click()
  const bonus = phone.getByRole('button', { name: /^Bônus do sorteio/ })
  await expect(bonus).toHaveAttribute('aria-pressed', 'true')
  const value = await points(game)
  await bonus.click()
  await expect(chip(game)).toHaveAttribute('aria-pressed', 'false')
  await expect(phone.getByRole('button', { name: /^Acertou/ })).toContainText(`+${value}`)
  await bonus.click()
  await expect(phone.getByRole('button', { name: /^Acertou/ })).toContainText(`+${value + 5}`)
  await phone.waitForTimeout(400)
  await phone.getByRole('button', { name: /^Acertou/ }).click()
  await expect.poll(() => game.score('Absolute Cinema')).toBe(value + 5)
})
