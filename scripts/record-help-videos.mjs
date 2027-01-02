/**
 * Grava os vídeos curtos da Ajuda jogando o app de verdade.
 *
 *   node scripts/record-help-videos.mjs [assunto...]
 *
 * Precisa do ffmpeg instalado. Sobe um servidor próprio, sem Supabase, e grava
 * em public/help. Regrave quando uma tela filmada mudar.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const PORT = 5217
const BASE = `http://127.0.0.1:${PORT}`
const SIZE = { width: 800, height: 500 }
const OUT = 'public/help'
/** Uma tela parada por mais tempo que isso é só o computador engasgando. */
const LONGEST_STILL = 1.2
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const button = (page, name, exact = true) => page.getByRole('button', { name, exact })
const openDemo = async (page) => {
  await page.goto(`${BASE}/control?mode=demo&demoTeams=3&demoMembers=3&demoQuestions=9`)
  await page.locator('.board-card').first().waitFor()
}
const openSetup = async (page) => {
  await page.goto(BASE)
  await page.getByRole('link', { name: 'Nova partida' }).click()
  await page.getByLabel('Nome do time 1').waitFor()
}
const pasteQuestions = async ({ page, click, type }) => {
  await click(button(page, 'Colar texto'))
  await type(page.getByLabel('Colar perguntas').last(), 'O Rei Leão\nNível 10\n1. Quem é o pai de Simba?\nMufasa', 28)
  await pause(900)
  await click(button(page, 'Adicionar ao quadro'), 1200)
}
const openFilms = async (page) => {
  await openSetup(page)
  for (const [index, name] of ['Ana', 'Bia'].entries()) {
    const player = page.getByPlaceholder('Nome do jogador e Enter').nth(index)
    await player.fill(name)
    await player.press('Enter')
  }
  await button(page, 'Escolher filmes').click()
}
const openEditor = async ({ page, click }) => {
  await click(page.getByTitle('Ver a ordem das jogadas'))
  await click(button(page, 'Editar ordem'))
}
const saveOrder = async ({ page, click }) => {
  await click(button(page, 'Salvar ordem'))
  await click(button(page, 'Confirmar'), 1100)
}
const answer = async ({ page, click }, index, outcome) => {
  await click(page.locator('.board-card[data-state="default"]').nth(index))
  await click(button(page, 'Mostrar resposta'), 900)
  await click(page.getByRole('button', { name: new RegExp(`^${outcome}`) }), 700)
}

/** `before` prepara sem filmar; `play` é o que aparece no vídeo. */
const scenes = {
  setup: {
    before: openSetup,
    play: async ({ page, click, type }) => {
      const player = page.getByPlaceholder('Nome do jogador e Enter')
      await type(page.getByLabel('Nome do time 1'), 'Pipoca')
      await type(player.nth(0), 'Ana, Leo')
      await player.nth(0).press('Enter')
      await type(page.getByLabel('Nome do time 2'), 'Guaraná')
      await type(player.nth(1), 'Bia, Rui')
      await player.nth(1).press('Enter')
      await click(button(page, 'Escolher filmes'))
      for (const film of ['Duna', 'O Rei Leão']) {
        await type(page.getByLabel('Nome do filme', { exact: true }), film)
        await page.keyboard.press('Enter')
      }
      await click(button(page, 'Adicionar perguntas em O Rei Leão'))
      await type(page.getByLabel('Pergunta', { exact: true }), 'Quem é o pai de Simba?')
      await type(page.getByLabel('Resposta', { exact: true }), 'Mufasa')
      await type(page.getByLabel('Pontos', { exact: true }), '20')
      await click(button(page, 'Começar partida'))
    },
  },
  drawTeams: {
    before: openSetup,
    play: async ({ page, click, type }) => {
      await click(button(page, 'Sortear times'))
      for (const [index, name] of ['Ana', 'Leo', 'Bia', 'Rui'].entries()) {
        const fields = page.getByRole('dialog').getByRole('textbox')
        const field = fields.nth(Math.min(index, await fields.count() - 1))
        await type(field, name)
        await field.press('Enter')
      }
      await click(page.getByRole('dialog').getByRole('button', { name: 'Sortear', exact: true }), 1300)
      await click(button(page, 'Usar estes times'))
    },
  },
  questions: {
    before: openFilms,
    play: async ({ page, click, type }) => {
      await pasteQuestions({ page, click, type })
    },
  },
  question: {
    before: openDemo,
    play: async (tools) => {
      await answer(tools, 1, 'Acertou')
      await answer(tools, 3, 'Parcial')
    },
  },
  split: {
    before: openDemo,
    play: async ({ page, click }) => {
      await click(page.locator('.board-card').nth(4))
      await click(page.getByRole('button', { name: /Dividir pontos/ }), 900)
      await click(page.getByRole('button', { name: /Metade para os outros/ }), 900)
      await click(button(page, 'Dar pontos'))
    },
  },
  mimica: {
    before: openDemo,
    play: async ({ page, click }) => {
      await click(button(page, 'Mímica'), 900)
      await click(button(page, 'Aumentar 10 pontos'))
      await click(page.getByRole('button', { name: /^Acertou/ }), 1100)
      await click(page.getByRole('button', { name: /^Todos/ }), 900)
      await click(page.getByRole('dialog').getByRole('button', { name: 'Fechar' }))
    },
  },
  bet: {
    before: async (page) => {
      await openDemo(page)
      for (let index = 0; index < 3; index += 1) {
        await page.locator('.board-card[data-state="default"]').first().click()
        await pause(600)
        await page.getByRole('button', { name: /^Acertou/ }).click()
        await pause(600)
      }
      await button(page, 'Menu').click()
      await button(page, 'Aposta final').click()
      await page.getByText('Pergunta em voz alta').waitFor()
    },
    play: async ({ page, click, type }) => {
      const dialog = page.getByRole('dialog', { name: 'Aposta final' })
      await click(dialog.getByRole('button', { name: 'Os Incríveis' }), 1000)
      await type(dialog.getByRole('spinbutton').nth(0), '5')
      await click(dialog.getByRole('button', { name: /^Apostar tudo/ }).nth(1), 700)
      await click(button(page, 'Ver a pergunta'), 1300)
      await click(button(page, 'Mostrar resposta'), 1000)
      await click(dialog.getByRole('button', { name: 'Errou' }).nth(0))
      await click(dialog.getByRole('button', { name: 'Acertou' }).nth(1), 900)
      await click(button(page, 'Fechar aposta'), 1100)
    },
  },
  orderEdit: {
    before: openDemo,
    play: async (tools) => {
      const { page, click, choose } = tools
      await openEditor(tools)
      await choose(page.getByLabel('Quem joga na posição 1'), 2)
      await click(page.getByRole('button', { name: /^Atrasar .*posição 2$/ }), 900)
      await saveOrder(tools)
    },
  },
  playerLeft: {
    before: openDemo,
    play: async (tools) => {
      const { page, click, choose } = tools
      await openEditor(tools)
      await choose(page.getByLabel('Escolher jogador'), 1)
      await click(button(page, 'Tirar das próximas'), 1300)
      await saveOrder(tools)
    },
  },
  playerJoined: {
    before: openDemo,
    play: async ({ page, click, type }) => {
      await click(button(page, 'Menu'))
      await click(button(page, 'Times e jogadores'))
      await click(button(page, 'Adicionar jogador').first())
      await type(page.getByRole('dialog').getByLabel('Nome do jogador 4').first(), 'Nina')
      await click(page.getByRole('dialog').getByRole('button', { name: 'Salvar', exact: true }), 1200)
    },
  },
  undo: {
    before: openDemo,
    play: async (tools) => {
      await answer(tools, 0, 'Acertou')
      await pause(700)
      await tools.click(tools.page.getByRole('navigation').getByRole('button', { name: 'Desfazer' }), 1200)
    },
  },
  theme: {
    before: openDemo,
    play: async ({ page, click }) => {
      await click(button(page, 'Menu'))
      await click(button(page, 'Tema'))
      await click(page.locator('button:has([data-theme-preview="dark"])'), 900)
      await click(page.locator('button:has([data-theme-preview="cinema"])'), 900)
      await click(page.getByRole('dialog').getByRole('button', { name: 'Fechar' }), 900)
    },
  },
}

/** O navegador não filma o ponteiro: desenha um e o leva até cada botão. */
const drawPointer = () => {
  const dot = document.createElement('div')
  dot.id = 'pointer'
  dot.style.cssText = 'position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(17,24,39,.55);border:2px solid #fff;box-shadow:0 2px 8px #0006;z-index:99999;pointer-events:none;transform:translate(400px,460px)'
  document.body.append(dot)
  addEventListener('mousemove', (event) => { dot.style.transform = `translate(${event.clientX}px,${event.clientY}px)` }, true)
  addEventListener('mousedown', (event) => {
    const ring = document.createElement('div')
    ring.style.cssText = `position:fixed;left:${event.clientX - 24}px;top:${event.clientY - 24}px;width:48px;height:48px;border-radius:50%;border:4px solid #4f46e5;z-index:99998;pointer-events:none`
    document.body.append(ring)
    ring.animate([{ transform: 'scale(.4)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], 450).onfinish = () => ring.remove()
  }, true)
}

const ease = (value) => value < 0.5 ? 2 * value * value : 1 - (-2 * value + 2) ** 2 / 2

function toolsFor(page) {
  let at = { x: 400, y: 460 }
  const glide = async (locator) => {
    await locator.waitFor()
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const from = at
    for (let step = 1; step <= 22; step += 1) {
      const amount = ease(step / 22)
      await page.mouse.move(from.x + (to.x - from.x) * amount, from.y + (to.y - from.y) * amount)
      await pause(16)
    }
    at = to
    await pause(160)
  }
  const click = async (locator, wait = 600) => {
    await glide(locator)
    await page.mouse.down()
    await page.mouse.up()
    await pause(wait)
  }
  return {
    page,
    click,
    type: async (locator, text, delay = 45) => {
      await click(locator, 120)
      await locator.fill('')
      await locator.pressSequentially(text, { delay })
      await pause(200)
    },
    choose: async (locator, index) => {
      await glide(locator)
      await locator.selectOption({ index })
      await pause(900)
    },
  }
}

async function record(browser, name) {
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1.5, locale: 'pt-BR' })
  await context.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort())
  const page = await context.newPage()
  const frames = mkdtempSync(join(tmpdir(), 'trivia-help-'))
  try {
    await scenes[name].before(page)
    await page.evaluate(drawPointer)

    const shots = []
    const cdp = await context.newCDPSession(page)
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = `${String(shots.length).padStart(5, '0')}.jpg`
      writeFileSync(join(frames, file), Buffer.from(data, 'base64'))
      shots.push({ file, at: metadata.timestamp })
      void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined)
    })
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1200, maxHeight: 750 })
    await pause(500)
    await scenes[name].play(toolsFor(page))
    await pause(1200)
    await cdp.send('Page.stopScreencast')

    const end = Date.now() / 1000
    const lengthOf = (from, to) => Math.min(LONGEST_STILL, Math.max(0.01, to - from))
    const seconds = shots.reduce((sum, { at }, index) => sum + lengthOf(at, shots[index + 1]?.at ?? end), 0)
    const list = shots.map(({ file, at }, index) => (
      `file '${file}'\nduration ${lengthOf(at, shots[index + 1]?.at ?? end).toFixed(3)}`
    ))
    writeFileSync(join(frames, 'list.txt'), [...list, `file '${shots.at(-1).file}'`].join('\n'))
    const encode = (args) => {
      const { status, stderr } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args])
      if (status !== 0) throw new Error(`${name}: ${stderr}`)
    }
    const video = join(OUT, `${name}.mp4`)
    encode(['-f', 'concat', '-i', join(frames, 'list.txt'), '-vf', 'fps=30,scale=960:600:flags=lanczos,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '27', '-movflags', '+faststart', '-an', '-map_metadata', '-1', video])
    encode(['-ss', String(seconds * 0.45), '-i', video, '-frames:v', '1', '-q:v', '6', join(OUT, `${name}.jpg`)])
    console.log(`${name}: ${seconds.toFixed(1)} s`)
  } finally {
    await context.close()
    rmSync(frames, { recursive: true })
  }
}

const wanted = process.argv.slice(2)
const names = wanted.length ? wanted : Object.keys(scenes)
mkdirSync(OUT, { recursive: true })

const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  stdio: 'ignore',
  detached: true,
})
let failed = false
try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await fetch(BASE).then(({ ok }) => ok, () => false)) break
    await pause(250)
  }
  const browser = await chromium.launch()
  const queue = [...names]
  await Promise.all(Array.from({ length: 2 }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      await record(browser, name).catch((error) => {
        failed = true
        console.error(`${name}: ${error.message}`)
      })
    }
  }))
  await browser.close()
} finally {
  process.kill(-server.pid)
}
process.exit(failed ? 1 : 0)
