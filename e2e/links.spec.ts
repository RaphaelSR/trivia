import { expect, test } from './support/test'

const token = '3f2b8c1e-7a4d-4a55-9d0e-2f6c1b7a9e10'

test('endereços antigos da demo e do jogo continuam abrindo', async ({ game, page }) => {
  await game.openDemo({ teams: 4, members: 4, questions: 18 })
  await expect(game.availableCards()).toHaveCount(18)

  // Modo desconhecido sempre abriu a demo.
  await page.goto('/control?mode=antigo')
  await expect(game.availableCards()).toHaveCount(27)
})

for (const parameter of ['session', 'game', 'token']) {
  test(`link de convite ?${parameter}= abre a tela de convite`, async ({ page }) => {
    await page.goto(`/claim?${parameter}=${token}`)
    await expect(page).toHaveURL(new RegExp(`/claim\\?${parameter}=`))
    await expect(page.getByRole('link', { name: 'Nova partida' })).toHaveCount(0)
    await expect(page.locator('#root')).not.toBeEmpty()
  })
}

test('o servidor de teste não recebe as chaves do .env.local', async ({ request }) => {
  const source = await (await request.get('/src/shared/services/vite-env.ts')).text()
  expect(source).toContain('VITE_SUPABASE_URL')
  expect(source).not.toContain('supabase.co')
})
