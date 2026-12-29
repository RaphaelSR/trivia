import type { Page } from '@playwright/test'
import { expect, test } from './support/test'

/** Imita o script do site publicado: um botão flutuante no canto e a janela de escolha. */
const publishedScript = `
  const start = () => {
    const style = document.createElement('style')
    style.textContent = '.rr-privacy--compact { all: unset; position: absolute; z-index: 20; display: grid; width: 44px; height: 44px } .rr-privacy--trivia { top: 12px; right: 12px }'
    document.head.append(style)
    const opener = document.createElement('button')
    opener.className = 'rr-privacy rr-privacy--compact rr-privacy--trivia'
    document.body.append(opener)
  }
  window.rrAnalytics = {
    openPrivacy: () => {
      const banner = document.createElement('section')
      banner.setAttribute('aria-label', 'Privacidade')
      banner.textContent = 'Escolha de cookies'
      document.body.append(banner)
    },
  }
  start()
`

const usePublishedScript = (page: Page) => page.route('**/analytics.js', (route) => (
  route.fulfill({ contentType: 'text/javascript', body: publishedScript })
))

test('o botão de privacidade do site não cobre o jogo e a escolha fica no menu @celular', async ({ game, page }) => {
  await usePublishedScript(page)
  await game.openDemo()
  await expect(page.locator('.rr-privacy--trivia')).toBeHidden()

  await page.getByRole('button', { name: 'Esconder pontos' }).click()
  await expect(page.getByRole('button', { name: 'Mostrar pontos' })).toBeVisible()

  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Privacidade e cookies' }).click()
  await expect(page.getByRole('region', { name: 'Privacidade' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

for (const path of ['/', '/claim']) {
  test(`a escolha de privacidade fica no rodapé de ${path} @celular`, async ({ page }) => {
    await usePublishedScript(page)
    await page.goto(path)
    await expect(page.locator('.rr-privacy--trivia')).toBeHidden()
    await page.getByRole('button', { name: 'Privacidade e cookies' }).click()
    await expect(page.getByRole('region', { name: 'Privacidade' })).toBeVisible()
  })
}
