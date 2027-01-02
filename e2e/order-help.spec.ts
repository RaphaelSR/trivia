import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './support/test'

const openOrder = async (page: Page) => {
  await page.getByTitle('Ver a ordem das jogadas').click()
}
const openEditor = async (page: Page) => {
  await openOrder(page)
  await page.getByRole('button', { name: 'Editar ordem' }).click()
}
const saveOrder = async (page: Page) => {
  await page.getByRole('button', { name: 'Salvar ordem' }).click()
  await page.getByRole('dialog', { name: 'Mudar a ordem das jogadas?' }).getByRole('button', { name: 'Confirmar' }).click()
}
const people = (page: Page) => page.getByLabel(/^Quem joga na posição/).evaluateAll((fields) => (
  fields.map((field) => (field as HTMLSelectElement).selectedOptions[0].text)
))

test('a ordem só muda depois de confirmar e o aviso desfaz @celular', async ({ game, page }) => {
  await game.openDemo()
  await game.answerCard()
  const current = await game.activePlayer()

  await openEditor(page)
  const before = await people(page)
  expect(before[0]).toBe(current)
  await page.getByRole('button', { name: /^Atrasar .*posição 2$/ }).click()
  await expect(page.getByRole('button', { name: /^Atrasar .*posição 3$/ })).toBeFocused()

  await page.getByRole('button', { name: 'Salvar ordem' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Mudar a ordem das jogadas?' })
  await expect(confirmation).toContainText(`Agora joga ${before[1]}, depois ${before[0]}.`)
  await confirmation.getByRole('button', { name: 'Cancelar' }).click()
  await saveOrder(page)
  expect(await game.activePlayer()).toBe(before[1])

  await page.getByRole('listitem').filter({ hasText: 'Ordem atualizada.' }).getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByTestId('active-player')).toHaveText(current)
})

test('quem saiu não volta nas próximas jogadas e sair sem salvar pergunta antes', async ({ game, page }) => {
  await game.openDemo()
  await openEditor(page)
  const leaving = (await people(page))[0]
  await page.getByLabel('Escolher jogador').selectOption({ label: leaving })
  await page.getByRole('button', { name: 'Tirar das próximas' }).click()
  expect(await people(page)).not.toContain(leaving)

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Continuar editando' }).click()
  await saveOrder(page)
  expect(await game.activePlayer()).not.toBe(leaving)

  await openEditor(page)
  expect(await people(page)).not.toContain(leaving)
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('dialog', { name: 'Ordem das jogadas' })).toBeVisible()
})

test('a ordem ajustada continua depois de recarregar, jogar e desfazer', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await game.setupTeams([{ name: 'Pipoca', players: ['Ana', 'Leo'] }, { name: 'Guaraná', players: ['Bia', 'Rui'] }])
  await game.importQuestions(path.resolve('src/__tests__/fixtures/legacy-library-export.json'))
  await game.startButton().click()
  await openEditor(page)
  await page.getByLabel('Quem joga na posição 1').selectOption({ label: 'Rui' })
  await page.getByLabel('Escolher jogador').selectOption({ label: 'Leo' })
  await page.getByRole('button', { name: 'Joga em seguida' }).click()
  const edited = await people(page)
  expect(edited.slice(0, 2)).toEqual(['Rui', 'Leo'])
  await saveOrder(page)

  // Sair pelo recarregar grava o que ainda estava na espera.
  await page.reload()
  await expect(page.getByTestId('active-player')).toHaveText('Rui')
  await game.answerCard()
  await expect(page.getByTestId('active-player')).toHaveText('Leo')
  await game.undo()
  await expect(page.getByTestId('active-player')).toHaveText('Rui')
  await openEditor(page)
  expect(await people(page)).toEqual(edited)
})

test('passar a vez pede confirmação', async ({ game, page }) => {
  await game.openDemo()
  const current = await game.activePlayer()
  await openOrder(page)
  await page.getByRole('button', { name: 'Passar a vez' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Passar a vez' })
  await confirmation.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByTestId('active-player')).toHaveText(current)
  await page.getByRole('button', { name: 'Passar a vez' }).click()
  await confirmation.getByRole('button', { name: 'Passar a vez' }).click()
  await expect(page.getByTestId('active-player')).not.toHaveText(current)
})

test('a ajuda abre na preparação e no jogo, busca e toca o vídeo @celular', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await page.getByRole('button', { name: 'Ajuda' }).click()
  await expect(page.getByRole('dialog', { name: 'Ajuda' })).toBeVisible()

  await game.openDemo()
  await game.openMenu('Ajuda')
  await page.getByRole('searchbox').fill('saiu')
  await page.getByRole('button', { name: /Alguém saiu no meio do jogo/ }).click()
  // Com movimento reduzido o vídeo espera a pessoa tocar.
  const video = page.locator('video')
  await expect(video).toHaveJSProperty('paused', true)
  await video.evaluate((element: HTMLVideoElement) => element.play())
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  const overflow = await page.getByRole('dialog').evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)
  expect(overflow).toBe(0)
})

test('o vídeo de apresentação abre na tela inicial e na Ajuda @celular', async ({ game, page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver como funciona' }).click()
  const dialog = page.getByRole('dialog', { name: 'Como funciona' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar' }).click()
  await expect(dialog).toHaveCount(0)

  await game.openDemo()
  await game.openMenu('Ajuda')
  await page.getByRole('button', { name: 'Ver como funciona' }).click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Ajuda' })).toBeVisible()
})
