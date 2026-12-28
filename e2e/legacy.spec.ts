import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from './support/test'
import type { LegacyFixture } from '../src/__tests__/fixtures/legacy'

const directory = path.resolve('src/__tests__/fixtures/legacy')

for (const file of readdirSync(directory).filter((name) => name.endsWith('.json'))) {
  const fixture = JSON.parse(readFileSync(path.join(directory, file), 'utf8')) as LegacyFixture

  test(`partida antiga continua do mesmo ponto: ${file}`, async ({ game, page }) => {
    await game.seedStorage(fixture.storage)
    await game.openGame(fixture.mode)
    await expect(page.getByRole('heading', { name: 'Como você quer começar?' })).toBeVisible()

    // Nada pode ser gravado antes de a pessoa escolher.
    const expectedStorage = Object.fromEntries(Object.entries(fixture.storage)
      .filter(([key]) => /session|checkpoint|pin/.test(key))
      .map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]))
    await page.waitForTimeout(1_300) // maior que o debounce do salvamento
    expect(await game.gameStorage()).toEqual(expectedStorage)

    await game.continueSavedGame()
    const { expected } = fixture
    await expect(game.answeredCards()).toHaveCount(expected.answered)
    await expect(game.availableCards()).toHaveCount(expected.total - expected.answered)
    for (const [team, score] of Object.entries(expected.scores)) {
      expect(await game.score(team)).toBe(score)
    }
    if (expected.activePlayer) expect(await game.activePlayer()).toBe(expected.activePlayer)

    // E sobrevive a uma recarga.
    await page.waitForTimeout(1_300)
    await page.reload()
    await game.continueSavedGame()
    await expect(game.answeredCards()).toHaveCount(expected.answered)
    const record = await game.activeRecord(fixture.mode)
    expect(record?.session.title).toBe(expected.title)
    expect(Object.fromEntries(record!.session.teams.map(({ name, score }) => [name, score]))).toEqual(expected.scores)
  })
}
