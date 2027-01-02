import { devices, type Page } from '@playwright/test'
import { expect, test } from './support/test'
import type { GamePage } from './support/game-page'

async function openAudience(game: GamePage): Promise<() => Promise<Page>> {
  await game.openMenu('Abrir para a turma')
  await expect(game.page.getByAltText('Código para a turma avaliar as perguntas pelo celular')).toBeVisible()
  const room = await game.page.evaluate(() => (JSON.parse(sessionStorage.getItem('trivia-audience-room') ?? '{}') as { code?: string }).code)
  return async () => {
    const phone = await game.page.context().newPage()
    // As abas dividem a memória; cada celular de verdade tem a sua.
    await game.page.evaluate(() => ['identity', 'phone'].forEach((key) => localStorage.removeItem(`trivia-audience-${key}`)))
    await phone.setViewportSize(devices['iPhone 13'].viewport)
    await phone.goto(`/turma#${room}`)
    await expect(phone.getByRole('heading', { name: 'Quem é você?' })).toBeVisible()
    return phone
  }
}

const rating = (phone: Page, name: string) => phone.getByRole('button', { name, exact: true })

test('a turma avalia, quem responde não, e a nota aparece só no final', async ({ game, page }) => {
  await game.openDemo({ teams: 3, members: 1, questions: 9 })
  const join = await openAudience(game)
  const first = await join()
  await first.getByRole('button', { name: 'João' }).click()
  const second = await join()
  await second.getByRole('button', { name: 'Cami' }).click()
  const guest = await join()
  await guest.getByRole('button', { name: 'Não estou jogando' }).click()
  await expect(page.getByRole('dialog')).toContainText('3 pessoas na turma')
  await expect(second.getByText('Esperando a primeira pergunta')).toBeVisible()
  await page.keyboard.press('Escape')

  // Vez de João: o time dele espera, os outros avaliam.
  await game.openCard()
  await expect(second.getByTestId('audience-question')).toHaveText(await page.getByTestId('question-text').innerText())
  await expect(first.getByText('Seu time está respondendo')).toBeVisible()
  await expect(rating(first, 'Boa pergunta')).toHaveCount(0)
  await rating(second, 'Confusa').click()
  await expect(second.getByText('Anotado')).toBeVisible()
  await rating(second, 'Boa pergunta').click()
  await expect(rating(second, 'Boa pergunta')).toHaveAttribute('aria-pressed', 'true')
  await expect(second.getByText('Anotado')).toBeVisible()

  // Depois de pontuar, ainda dá para avaliar a última.
  await game.applyOutcome('Acertou')
  await expect(guest.getByText('Última pergunta')).toBeVisible()
  await rating(guest, 'Boa pergunta').click()
  await expect(guest.getByText('Anotado')).toBeVisible()
  // Recarregar e avaliar de novo troca o voto, não soma outro.
  await guest.reload()
  await rating(guest, 'Boa pergunta').click()
  await expect(guest.getByText('Anotado')).toBeVisible()
  const score = await game.score('Absolute Cinema')

  await game.openCard()
  await rating(first, 'Difícil demais').click()
  await expect(first.getByText('Anotado')).toBeVisible()
  await game.applyOutcome('Anular')
  // Avaliar nunca mexe nos pontos nem aparece antes da hora.
  expect(await game.score('Absolute Cinema')).toBe(score)
  await expect(page.getByTestId('host-grade')).toHaveCount(0)

  await game.openMenu('Placar final')
  await page.getByRole('button', { name: 'Mostrar resultado' }).click()
  await expect(page.getByTestId('host-grade')).toContainText('8,3 de 10')
  await expect(page.getByTestId('host-grade')).toContainText('3 avaliações')

})

test('o código da turma não controla a partida, e encerrar desliga todo mundo', async ({ game, page }) => {
  await game.openDemo()
  const join = await openAudience(game)
  const phone = await join()
  const room = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('trivia-audience-room') ?? '{}') as { code?: string }).code)
  const intruder = await page.context().newPage()
  await intruder.goto(`/remote#${room}`)
  await expect(intruder.getByText('Procurando a partida…')).toBeVisible()
  await intruder.waitForTimeout(1500)
  await expect(intruder.getByTestId('remote-active')).toHaveCount(0)

  // Lido pelo leitor do app, o link da turma abre a turma.
  const reader = await page.context().newPage()
  await reader.goto('/remote')
  await reader.getByLabel('Ou cole o link da partida').fill(`https://trivia.exemplo/turma#${room}`)
  await reader.getByRole('button', { name: 'Entrar' }).click()
  await expect(reader.getByRole('heading', { name: 'Quem é você?' })).toBeVisible()

  await page.getByRole('button', { name: 'Encerrar turma' }).click()
  await expect(phone.getByText('A turma foi encerrada')).toBeVisible()
})
