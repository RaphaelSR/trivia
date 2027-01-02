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
    const { expected } = fixture
    if (Object.keys(expected.scores).length === 0) {
      // Só com perguntas: falta criar os times, e nada do quadro se perde.
      await expect(game.nextButton()).toBeDisabled()
      await game.setupTeams([{ name: 'A', players: ['Ana'] }, { name: 'B', players: ['Bia'] }])
      await game.nextButton().click()
      await game.startButton().click()
      await expect(game.availableCards()).toHaveCount(expected.total - expected.answered)
      return
    }
    await expect(game.answeredCards()).toHaveCount(expected.answered)
    await expect(game.availableCards()).toHaveCount(expected.total - expected.answered)
    for (const [team, score] of Object.entries(expected.scores)) {
      expect(await game.score(team)).toBe(score)
    }
    if (expected.activePlayer) expect(await game.activePlayer()).toBe(expected.activePlayer)

    // E sobrevive a uma recarga.
    await page.waitForTimeout(1_300)
    await page.reload()
    await expect(game.answeredCards()).toHaveCount(expected.answered)
    for (const key of Object.keys(fixture.storage).filter((name) => /session|checkpoint|pin/.test(name))) {
      // O ID fixo antigo ganha um próprio ao abrir (regra da conta).
      if (key.endsWith('session-empty-session')) continue
      expect(Object.keys(await game.gameStorage())).toContain(key)
    }
    const record = await game.activeRecord(fixture.mode)
    expect(record?.session.title).toBe(expected.title)
    expect(Object.fromEntries(record!.session.teams.map(({ name, score }) => [name, score]))).toEqual(expected.scores)
  })
}
