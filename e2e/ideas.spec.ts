import { expect, test } from './support/test'

const REPLY = `**Matrix**

**Nível 5**
1. Que cor de pílula Neo toma?
Vermelha

**Nível 10**
1. Qual é o nome da nave de Morpheus?
Nabucodonosor`

test('pede ideias à IA da pessoa, confere e adiciona só o que foi escolhido @celular', async ({ game, page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await game.openGame()
  await game.setupTeams([{ name: 'A', players: ['Ana'] }, { name: 'B', players: ['Bia'] }])
  await game.nextButton().click()
  await page.getByLabel('Nome do filme').fill('Matrix')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Colar texto' }).click()
  const dialog = page.getByRole('dialog', { name: 'Colar perguntas' })
  await dialog.getByText('Pedir ideias a uma IA').click()
  await expect(dialog.getByLabel('Filmes ou assuntos')).toHaveValue('Matrix')
  await dialog.getByRole('button', { name: '20', exact: true }).click()
  await dialog.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(dialog.getByText('Pedido copiado')).toBeVisible()
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('- Matrix')
  expect(prompt).toContain('níveis 5, 10.')
  expect(prompt).not.toContain('{{')
  await dialog.getByText('Pedir ideias a uma IA').click()
  await dialog.getByRole('textbox', { name: 'Colar perguntas' }).fill(REPLY)
  await dialog.locator('summary', { hasText: 'Matrix' }).click()
  await dialog.getByLabel('Usar: Que cor de pílula Neo toma?').uncheck()
  await expect(dialog.locator('summary', { hasText: 'Matrix' })).toContainText('1 pergunta')
  await expect(dialog.getByRole('link', { name: 'Conferir na Wikipédia' }).first()).toHaveAttribute('href', /^https:\/\/pt\.wikipedia\.org\//)
  await dialog.getByRole('button', { name: 'Adicionar ao quadro' }).click()
  await page.getByRole('button', { name: 'Perguntas de Matrix' }).click()
  await expect(page.locator('[data-field="question"]')).toHaveCount(1)
  await expect(page.locator('[data-field="question"]')).toHaveValue('Qual é o nome da nave de Morpheus?')

  // Colar de novo soma ao filme: a repetida é corrigida e nenhuma some.
  await page.getByRole('button', { name: 'Colar texto' }).click()
  await dialog.getByRole('textbox', { name: 'Colar perguntas' }).fill('matrix\nNível 15\n1. Qual é o nome da nave de  morpheus?\nNabuco\n2. Quem é o Escolhido?\nNeo')
  await dialog.getByRole('button', { name: 'Adicionar ao quadro' }).click()
  await expect(page.locator('[data-field="question"]')).toHaveCount(2)
  await expect(page.locator('[data-field="question"]').first()).toHaveValue('Qual é o nome da nave de Morpheus?')
  await expect(page.getByLabel('Resposta', { exact: true }).first()).toHaveValue('Nabuco')
})
