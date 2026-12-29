import { test as base, expect } from '@playwright/test'
import { GamePage } from './game-page'

type Fixtures = {
  game: GamePage
  isolation: void
}

export const test = base.extend<Fixtures>({
  isolation: [async ({ context, page }, run) => {
    const crashes: string[] = []
    const supabaseCalls: string[] = []
    await context.route((url) => url.hostname !== '127.0.0.1', async (route) => {
      if (route.request().url().includes('supabase')) supabaseCalls.push(route.request().url())
      await route.abort()
    })
    page.on('pageerror', (error) => crashes.push(error.message))

    await run()

    expect(supabaseCalls, 'nenhum teste pode chamar o Supabase').toEqual([])
    expect(crashes, 'a página não pode quebrar').toEqual([])
  }, { auto: true }],
  game: async ({ page }, run) => {
    await run(new GamePage(page))
  },
})

export { expect }
