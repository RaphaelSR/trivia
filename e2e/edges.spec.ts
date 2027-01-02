import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support/test'

/** Barra de status e barra de navegação de um Android, ou recorte e traço de um iPhone. */
const UPRIGHT = { size: { width: 390, height: 844 }, insets: { top: 59, right: 0, bottom: 48, left: 0 } }
const SIDEWAYS = { size: { width: 844, height: 390 }, insets: { top: 0, right: 59, bottom: 21, left: 59 } }

async function hold(page: Page, { size, insets }: typeof UPRIGHT) {
  await page.setViewportSize(size)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
}

/** Nenhum controle visível pode ficar embaixo das barras do sistema. */
async function expectClear(page: Page, { size, insets }: typeof UPRIGHT, where: Locator = page.locator('body')) {
  await page.waitForTimeout(500)
  const covered = await where.locator('button:visible, a:visible, input:visible').evaluateAll((elements, area) => elements
    .filter((element) => {
      const box = element.getBoundingClientRect()
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      // Só conta o que está mesmo à mostra, não o que rolou ou ficou atrás de uma janela.
      const shown = x > 0 && y > 0 && x < innerWidth && y < innerHeight && element.contains(document.elementFromPoint(x, y))
      const scrolls = element.closest('[class*="overflow-y-auto"], [class*="overflow-x-auto"], .overflow-auto')
      return shown && !scrolls && (box.top < area.top || box.bottom > area.bottom || box.left < area.left || box.right > area.right)
    })
    .map((element) => `${element.getAttribute('aria-label') ?? element.textContent} ${JSON.stringify(element.getBoundingClientRect())}`), {
    top: insets.top, left: insets.left, right: size.width - insets.right, bottom: size.height - insets.bottom,
  })
  expect(covered).toEqual([])
}

for (const [name, device] of [['em pé', UPRIGHT], ['deitado', SIDEWAYS]] as const) {
  test(`barras do sistema não cobrem o jogo com o celular ${name}`, async ({ page, game }) => {
    await hold(page, device)
    await page.goto('/')
    await expectClear(page, device)
    await page.goto('/remote')
    await expectClear(page, device)
    await page.goto('/control?mode=offline')
    await expect(page.getByLabel('Nome do time 1')).toBeVisible()
    await expectClear(page, device)

    await game.openDemo()
    await expectClear(page, device)
    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await expectClear(page, device, page.getByRole('dialog'))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Mímica', exact: true }).click()
    await expectClear(page, device, page.getByRole('dialog'))
    await page.keyboard.press('Escape')
    await game.openCard()
    await expectClear(page, device, page.getByRole('dialog'))
  })

  test(`barras do sistema não cobrem o controle com o celular ${name}`, async ({ game }) => {
    await game.openDemo()
    await game.openMenu('Controlar pelo celular')
    await expect(game.page.getByAltText('Código para controlar a partida pelo celular')).toBeVisible()
    const room = await game.page.evaluate(() => (JSON.parse(sessionStorage.getItem('trivia-remote-room') ?? '{}') as { code?: string }).code)
    const phone = await game.page.context().newPage()
    await hold(phone, device)
    await phone.goto(`/remote#${room}`)
    await expect(phone.getByTestId('remote-active')).toBeVisible()
    await expectClear(phone, device)
    await phone.getByRole('button', { name: 'Sortear' }).click()
    await expect(phone.getByTestId('remote-question')).toBeVisible()
    await expectClear(phone, device)
    await phone.getByRole('button', { name: 'Voltar ao quadro' }).click()
    await phone.getByRole('button', { name: 'Mímica' }).click()
    await expect(phone.getByTestId('remote-performer')).toBeVisible()
    await expectClear(phone, device)
    await phone.getByRole('button', { name: 'Criar lista' }).click()
    await expectClear(phone, device, phone.getByRole('dialog'))
    await phone.getByRole('button', { name: 'Guardar' }).click()
  })
}

test('a barra de status acompanha o tema', async ({ page }) => {
  await page.goto('/')
  const color = () => page.locator('meta[name="theme-color"]').getAttribute('content')
  const before = await color()
  await page.evaluate(() => localStorage.setItem('trivia-theme-mode', 'dark'))
  await page.reload()
  await expect.poll(color).not.toBe(before)
})

test('celular pequeno deitado: pergunta e os cinco resultados cabem', async ({ game, page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await game.openDemo()
  await game.openCard()
  await page.waitForTimeout(500)
  for (const name of [/^Acertou/, /^Parcial/, /^Errou/, /^Anular/, /^Dividir/]) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  }
  await expect(page.getByTestId('question-text')).toBeInViewport({ ratio: 0.5 })
})
