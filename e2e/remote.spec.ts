import { devices, type Page } from '@playwright/test'
import { expect, test } from './support/test'
import type { GamePage } from './support/game-page'

/** Sem Supabase nos testes, notebook e celular conversam por abas do mesmo navegador. */
async function connect(game: GamePage, options = {}): Promise<Page> {
  await game.openDemo(options)
  return openPhone(game)
}

async function openPhone(game: GamePage): Promise<Page> {
  await game.openMenu('Controlar pelo celular')
  await expect(game.page.getByAltText('Código para controlar a partida pelo celular')).toBeVisible()
  const room = await game.page.evaluate(() => (JSON.parse(sessionStorage.getItem('trivia-remote-room') ?? '{}') as { code?: string }).code)
  const phone = await game.page.context().newPage()
  await phone.setViewportSize(devices['iPhone 13'].viewport)
  await phone.goto(`/remote#${room}`)
  await expect(phone.getByTestId('remote-active')).toBeVisible()
  // O código some da TV quando o celular entra.
  await expect(game.page.getByRole('dialog')).toHaveCount(0)
  return phone
}

test('celular abre a carta, espia a resposta, mostra na TV, pontua e desfaz', async ({ game, page }) => {
  const phone = await connect(game)
  const first = await game.activePlayer()
  await expect(phone.getByTestId('remote-active')).toHaveText(first)

  const card = phone.getByTestId('remote-card').first()
  const points = Number(await card.innerText())
  await card.click()
  await expect(page.getByTestId('question-text')).toBeVisible()
  await expect(phone.getByTestId('remote-question')).toHaveText(await page.getByTestId('question-text').innerText())

  await phone.getByRole('button', { name: 'Ver resposta só aqui' }).click()
  await expect(phone.getByTestId('remote-answer')).toBeVisible()
  await expect(page.getByTestId('answer-text')).toHaveCount(0)
  await phone.getByRole('button', { name: 'Mostrar na TV' }).click()
  await expect(page.getByTestId('answer-text')).toBeVisible()

  await phone.getByRole('button', { name: 'Iniciar tempo' }).click()
  await expect(page.getByRole('button', { name: 'Pausar tempo' })).toBeVisible()
  await expect(phone.getByRole('button', { name: 'Pausar tempo' })).toBeVisible()

  // O jogo ignora pontuar logo após abrir a carta, como em um duplo toque.
  await phone.waitForTimeout(400)
  await phone.getByRole('button', { name: /^Acertou/ }).click()
  await expect(phone.getByTestId('remote-active')).not.toHaveText(first)
  expect(await game.score('Absolute Cinema')).toBe(points)

  await phone.getByRole('button', { name: 'Desfazer' }).click()
  await phone.getByRole('dialog').getByRole('button', { name: 'Desfazer' }).click()
  await expect(phone.getByTestId('remote-active')).toHaveText(first)
  expect(await game.score('Absolute Cinema')).toBe(0)
  await expect(phone.getByTestId('remote-card').first()).toBeEnabled()
})

test('mouse e celular se acompanham, e janela de edição trava o celular', async ({ game, page }) => {
  const phone = await connect(game)
  await game.openCard()
  await expect(phone.getByTestId('remote-question')).toBeVisible()
  await phone.getByRole('button', { name: 'Voltar ao quadro' }).click()
  await expect(page.getByTestId('question-text')).toHaveCount(0)

  await phone.getByRole('button', { name: 'Sortear' }).click()
  await expect(page.getByTestId('question-text')).toBeVisible()
  await page.getByRole('button', { name: 'Voltar ao quadro' }).click()
  await expect(phone.getByRole('button', { name: 'Sortear' })).toBeVisible()

  await game.openMenu('Times e jogadores')
  await expect(phone.getByText('O notebook está com uma janela aberta')).toBeVisible()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(phone.getByTestId('remote-active')).toBeVisible()
})

test('mímica: a palavra fica só no celular, pontuar troca a palavra e o final é confirmado', async ({ game, page }) => {
  const phone = await connect(game)
  await phone.getByRole('button', { name: 'Mímica' }).click()
  await expect(page.getByTestId('mimica-active-participant')).toBeVisible()
  await phone.getByRole('button', { name: 'Criar lista' }).click()
  await phone.getByLabel('Uma mímica por linha').fill('Palavra secreta um\n\nPalavra secreta dois')
  await phone.getByRole('button', { name: 'Guardar', exact: true }).click()

  await expect(phone.getByText('1 de 2')).toBeVisible()
  await expect(phone.getByTestId('secret-word')).toHaveCount(0)
  await phone.getByRole('button', { name: 'Mostrar palavra' }).click()
  await expect(phone.getByTestId('secret-word')).toHaveText('Palavra secreta um')
  expect(await page.content()).not.toContain('Palavra secreta')

  const performer = await phone.getByTestId('remote-performer').innerText()
  await phone.getByRole('button', { name: /^Acertou/ }).click()
  await expect(phone.getByTestId('remote-performer')).not.toHaveText(performer)
  await expect(phone.getByText('2 de 2')).toBeVisible()
  await expect(phone.getByTestId('secret-word')).toHaveCount(0)

  await phone.getByRole('button', { name: 'Voltar ao quadro' }).click()
  await phone.getByRole('button', { name: 'Placar final' }).click()
  await expect(page.getByText('Fim da partida')).toHaveCount(0)
  await phone.getByRole('button', { name: 'Mostrar resultado' }).click()
  await expect(page.getByText('Fim da partida')).toBeVisible()
  // Quem conduz também joga: o celular não conta quem venceu antes da TV.
  await expect(phone.getByText('O resultado está na TV')).toBeVisible()
  await expect(phone.getByText('Absolute Cinema')).toHaveCount(0)
  await phone.getByRole('button', { name: 'Voltar ao quadro' }).click()
  await expect(page.getByText('Fim da partida')).toHaveCount(0)
})

test('recarregar qualquer lado reconecta; desconectar invalida o código', async ({ game, page }) => {
  const phone = await connect(game)
  await phone.reload()
  await expect(phone.getByTestId('remote-active')).toBeVisible()
  await page.reload()
  await game.availableCards().first().waitFor()
  await expect(page.getByTestId('remote-connected')).toBeVisible({ timeout: 8_000 })

  await game.openMenu('Controlar pelo celular')
  await expect(page.getByAltText('Código para controlar a partida pelo celular')).toHaveCount(0)
  await page.getByRole('button', { name: 'Desconectar' }).click()
  await expect(phone.getByText('Controle desligado')).toBeVisible()
  await phone.reload()
  await expect(phone.getByText('Procurando a partida…')).toBeVisible()
})

test('link com código quebrado avisa e oferece ler outro', async ({ page }) => {
  await page.goto('/remote#abc')
  await expect(page.getByRole('alert')).toHaveText('Este link não abre nenhuma partida')
  await expect(page.getByRole('button', { name: 'Ler código' })).toBeVisible()
})

test('partida nova sem perguntas: o celular explica e libera a mímica; as perguntas chegam depois', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams([{ name: 'Pipoca', players: ['Ana', 'Leo'] }, { name: 'Guaraná', players: ['Bia', 'Rui'] }])
  await game.nextButton().click()
  const film = page.getByLabel('Nome do filme', { exact: true })
  await film.fill('Duna')
  await film.press('Enter')
  await game.startButton().click()

  const phone = await openPhone(game)
  await expect(phone.getByText('Ainda não há perguntas. Adicione no notebook ou jogue mímica.')).toBeVisible()
  await expect(phone.getByRole('button', { name: 'Sortear' })).toHaveCount(0)
  await expect(phone.getByRole('button', { name: 'Mímica' })).toBeEnabled()

  await page.getByRole('button', { name: 'Adicionar perguntas em Duna' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Adicionar pergunta', exact: true }).click()
  await page.keyboard.type('Que planeta é esse?')
  await page.keyboard.press('Escape')
  await expect(phone.getByTestId('remote-card')).toHaveCount(1)
})

/** Repete o pedido de um celular como se outro aparelho tivesse tocado no mesmo instante. */
test('dois celulares no mesmo instante pontuam a carta uma vez só', async ({ game, page }) => {
  const phone = await connect(game)
  const room = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('trivia-remote-room') ?? '{}') as { code?: string }).code)
  const points = Number(await phone.getByTestId('remote-card').first().innerText())
  await phone.getByTestId('remote-card').first().click()
  await expect(phone.getByTestId('remote-question')).toBeVisible()
  await phone.waitForTimeout(400)
  const accepted = await phone.evaluate((code) => new Promise<boolean[]>((resolve) => {
    const channel = new BroadcastChannel(`trivia-remote-${code}`)
    const answers: boolean[] = []
    channel.onmessage = ({ data }) => {
      if (data.kind === 'ack') {
        answers.push(data.accepted)
        if (answers.length === 2) resolve(answers)
      }
      if (data.kind !== 'state' || answers.length || !data.state.question) return
      const { question, version, teams } = data.state
      for (const name of ['um', 'dois']) {
        channel.postMessage({ from: 'phone', kind: 'command', phone: name, id: name, seen: version, command: {
          type: 'score', tileId: question.tileId, distributions: [{ teamId: teams[0].id, points: 7 }],
        } })
      }
    }
    channel.postMessage({ from: 'phone', kind: 'ping', phone: 'um' })
  }), room)
  expect(points).toBeGreaterThan(0)
  expect(accepted).toEqual([true, false])
  expect(await game.score('Absolute Cinema')).toBe(7)
})

test('abrir outra partida desliga o celular da anterior', async ({ game, page }) => {
  await game.openGame()
  await game.setupTeams([{ name: 'Pipoca', players: ['Ana'] }, { name: 'Guaraná', players: ['Bia'] }])
  await game.nextButton().click()
  await page.getByLabel('Nome do filme', { exact: true }).fill('Duna')
  await page.getByLabel('Nome do filme', { exact: true }).press('Enter')
  await game.startButton().click()
  const phone = await openPhone(game)

  await game.openMenu('Minhas partidas')
  await page.getByRole('button', { name: 'Nova partida' }).click()
  await expect(phone.getByText('Controle desligado')).toBeVisible()
  await expect(page.getByLabel('Nome do time 1')).toBeVisible()
  await expect(page.getByTestId('remote-connected')).toHaveCount(0)
})

test('a aba duplicada não disputa o celular', async ({ game, page, context }) => {
  const phone = await connect(game)
  const saved = await page.evaluate(() => sessionStorage.getItem('trivia-remote-room') ?? '')
  const copy = await context.newPage()
  await copy.addInitScript((room) => sessionStorage.setItem('trivia-remote-room', room), saved)
  await copy.goto(page.url())
  await expect(copy.getByTestId('active-player')).toBeVisible()
  await phone.getByRole('button', { name: 'Mímica' }).click()
  await expect(page.getByTestId('mimica-active-participant')).toBeVisible()
  await expect(copy.getByTestId('mimica-active-participant')).toHaveCount(0)
})

test('o código sai do endereço e os pontos dos times não chegam ao celular', async ({ game }) => {
  const phone = await connect(game)
  expect(new URL(phone.url()).hash).toBe('')
  const keys = await phone.evaluate(() => new Promise<string[]>((resolve) => {
    const channel = new BroadcastChannel(`trivia-remote-${localStorage.getItem('trivia-last-remote-room')}`)
    channel.onmessage = ({ data }) => { if (data.kind === 'state') resolve(Object.keys(data.state.teams[0]).sort()) }
    channel.postMessage({ from: 'phone', kind: 'ping', phone: 'curioso' })
  }))
  expect(keys).toEqual(['color', 'id', 'name'])
})
