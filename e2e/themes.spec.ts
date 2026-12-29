import { expect, test } from './support/test'

test('todos os temas abrem pelo seletor, sem quebrar, e a escolha fica guardada', async ({ page }) => {
  test.slow()
  await page.goto('/')
  await page.getByRole('button', { name: 'Tema e sons' }).click()

  const options = page.locator('[data-theme-option]')
  await expect(options.first()).toBeVisible()
  const ids = await options.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-theme-option')))
  expect(ids.length).toBeGreaterThan(40)
  for (const id of ids) {
    await page.locator(`[data-theme-option="${id}"]`).click()
    await expect(page.locator(`canvas[data-living-scene="${id}"]`)).toBeAttached()
  }

  await page.getByRole('button', { name: 'Países' }).click()
  await page.getByRole('button', { name: 'Argentina' }).click()
  await page.reload()
  await expect(page.locator('canvas[data-living-scene="argentina"]')).toBeAttached()
})

test('a festa do tema não atrapalha a jogada seguinte @celular', async ({ game, page }) => {
  await page.addInitScript(() => localStorage.setItem('trivia-theme-mode', 'argentina'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await game.openDemo()

  await game.answerCard()
  await expect(page.locator('[data-theme-celebration="argentina"]')).toBeAttached()
  await game.openCard()
  await expect(page.getByTestId('question-text')).toBeVisible()
})
