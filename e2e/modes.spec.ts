import { expect, test } from './support/test'

test('carta em dobro: secreta no quadro, avisa ao abrir e só quem acerta ganha a mais', async ({ game, page }) => {
  await game.openDemo({ teams: 2, members: 1, questions: 9 })
  await game.openMenu('Regras do jogo')
  const rules = page.getByRole('dialog', { name: 'Regras do jogo' })
  await expect(rules.getByTestId('double-cards')).toHaveText('Nenhuma')
  for (let index = 0; index < 5; index += 1) await rules.getByRole('button', { name: 'Mais cartas em dobro' }).click()
  await expect(rules.getByTestId('double-cards')).toHaveText('5 cartas')
  await expect(rules.getByRole('button', { name: 'Mais cartas em dobro' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByText('dobro')).toHaveCount(0)

  // Cinco de nove cartas: em cinco abertas há pelo menos uma.
  let found = 0
  for (let index = 0; index < 5; index += 1) {
    const points = await game.openCard()
    const chip = page.getByRole('button', { name: `Vale o dobro, +${points} pontos` })
    const double = await chip.count() > 0
    await expect(page.getByRole('button', { name: /^Acertou/ })).toContainText(`+${double ? points * 2 : points}`)
    await expect(page.getByRole('button', { name: /^Parcial/ })).toContainText(`+${Math.round(points / 2)}`)
    if (double) {
      found += 1
      await chip.click()
      await expect(page.getByRole('button', { name: /^Acertou/ })).toContainText(`+${points}`)
      await chip.click()
    }
    await game.applyOutcome('Acertou')
  }
  expect(found).toBeGreaterThan(0)
})

test('aposta final com carta do quadro: limites, resultado, desfazer @celular', async ({ game, page }) => {
  await game.openDemo({ teams: 2, members: 1, questions: 6 })
  const won = await game.answerCard('Acertou')
  await game.openMenu('Aposta final')
  const bet = page.getByRole('dialog', { name: 'Aposta final' })
  await bet.getByRole('button').filter({ hasNotText: /voz alta/ }).nth(1).click()
  await expect(bet.getByTestId('bet-question')).toHaveCount(0)
  // O foco acompanha o passo: o próximo Tab continua dentro da aposta.
  await expect.poll(() => bet.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  const [first, second] = await bet.getByRole('spinbutton').all()
  await bet.getByRole('button', { name: /Apostar tudo/ }).first().click()
  await expect(first).toHaveValue(String(Math.max(won, 10)))
  await second.fill('999')
  await expect(second).toHaveValue('10')

  // Sair com apostas anotadas pede confirmação.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Continuar a aposta' }).click()
  await bet.getByRole('button', { name: 'Ver a pergunta' }).click()
  await expect(bet.getByTestId('bet-question')).not.toBeEmpty()
  await bet.getByRole('button', { name: 'Mostrar resposta' }).click()
  await expect(bet.getByRole('button', { name: 'Fechar aposta' })).toBeDisabled()
  await bet.getByRole('button', { name: 'Errou' }).first().click()
  await bet.getByRole('button', { name: 'Acertou' }).last().click()
  await bet.getByRole('button', { name: 'Fechar aposta' }).click()
  await expect(page.getByText('Aposta fechada.')).toBeVisible()
  expect(await game.score('Absolute Cinema')).toBe(0)
  expect(await game.score('Darth Aperol')).toBe(10)
  await game.undo()
  expect(await game.score('Absolute Cinema')).toBe(won)
  expect(await game.score('Darth Aperol')).toBe(0)
})

test('aposta final em voz alta não precisa de pergunta escrita e indica outros jogos no fim', async ({ game, page }) => {
  await game.openDemo({ teams: 2, members: 1, questions: 4 })
  await game.openMenu('Aposta final')
  const bet = page.getByRole('dialog', { name: 'Aposta final' })
  await bet.getByRole('button', { name: 'Pergunta em voz alta' }).click()
  await bet.getByRole('button', { name: /Apostar tudo/ }).first().click()
  await bet.getByRole('button', { name: 'Fazer a pergunta' }).click()
  await expect(bet.getByTestId('bet-question')).toHaveText('Faça a pergunta em voz alta')
  await bet.getByRole('button', { name: 'Acertou' }).click()
  await bet.getByRole('button', { name: 'Fechar aposta' }).click()
  expect(await game.score('Absolute Cinema')).toBe(10)
  await game.openMenu('Placar final')
  await page.getByRole('button', { name: 'Mostrar resultado' }).click()
  const link = page.getByRole('link', { name: 'Outros jogos: Joguntô' })
  await expect(link).toHaveAttribute('href', 'https://jogunto.com.br')
  await expect(link).toHaveAttribute('rel', /noopener/)
})
