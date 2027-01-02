/**
 * Grava o vídeo de apresentação jogando uma partida de verdade, com TV e celular.
 *
 *   node scripts/record-promo.mjs            grava
 *   node scripts/record-promo.mjs --ensaio   só confere os passos, depressa e sem gravar
 *
 * Precisa do ffmpeg. Sobe um servidor próprio, sem Supabase: TV e celular são duas
 * molduras da mesma página (promo-stage.html) e conversam pelo canal entre abas.
 * Se uma tela mudar e um passo não existir mais, a gravação para com erro.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import QRCode from 'qrcode'

const PORT = 5218
const BASE = `http://127.0.0.1:${PORT}`
const SIZE = { width: 1920, height: 1080 }
const OUT = 'public/promo'
const CHAPTERS = 'src/shared/constants/promo-chapters.json'
const ADDRESS = readFileSync('public/CNAME', 'utf8').trim()
/** Uma tela parada por mais tempo que isso é só o computador engasgando. */
const LONGEST_STILL = 3.5
const REHEARSAL = process.argv.includes('--ensaio')
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, REHEARSAL ? Math.min(ms, 450) : ms))

const QUESTIONS = `O Rei Leão
Nível 10
1. Quem é o pai de Simba?
Mufasa
Nível 20
1. Qual é o lema de Timão e Pumba?
Hakuna Matata
Nível 30
1. Quem é o irmão de Mufasa?
Scar

Matrix
Nível 10
1. Qual pílula Neo escolhe?
A vermelha
Nível 20
1. Quem interpreta Neo?
Keanu Reeves
Nível 30
1. Qual é o nome da nave de Morpheus?
Nabucodonosor

Shrek
Nível 10
1. Quem é o melhor amigo de Shrek?
Burro
Nível 20
1. Com quem Shrek se casa?
Fiona
Nível 30
1. Quem quer se casar com Fiona no primeiro filme?
Lorde Farquaad`

const THEMES = ['sao-joao', 'deep-space', 'underwater', 'japan', 'neon-city']

const pointerStyle = (finger) => finger
  ? 'width:54px;height:54px;margin:-27px 0 0 -27px;background:rgba(17,24,39,.28);border:3px solid rgba(255,255,255,.95)'
  : 'width:34px;height:34px;margin:-17px 0 0 -17px;background:rgba(17,24,39,.55);border:3px solid #fff'

/** Cada aparelho tem o seu ponteiro, desenhado dentro da própria página. */
function device(frame, finger) {
  const moveTo = async (locator) => {
    await locator.waitFor({ timeout: 8000 })
    await locator.evaluate((element, style) => {
      const doc = element.ownerDocument
      let dot = doc.getElementById('pointer')
      if (!dot) {
        dot = doc.createElement('div')
        dot.id = 'pointer'
        dot.style.cssText = `position:fixed;left:0;top:0;border-radius:50%;box-shadow:0 2px 10px #0006;z-index:99999;pointer-events:none;transition:transform .36s cubic-bezier(.45,0,.2,1),opacity .25s;transform:translate(${innerWidth / 2}px,${innerHeight * 0.8}px);${style}`
        doc.body.append(dot)
        dot.getBoundingClientRect()
      }
      clearTimeout(dot.leaving)
      dot.style.opacity = '1'
      element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const box = element.getBoundingClientRect()
      dot.style.transform = `translate(${box.x + box.width / 2}px,${box.y + box.height / 2}px)`
    }, pointerStyle(finger))
    await pause(400)
  }
  const click = async (locator, wait = 600) => {
    await moveTo(locator)
    await locator.evaluate((element) => {
      const dot = element.ownerDocument.getElementById('pointer')
      const ring = dot.cloneNode()
      ring.id = ''
      const spot = element.getBoundingClientRect()
      ring.style.transition = ring.style.transform = 'none'
      ring.style.left = `${spot.x + spot.width / 2}px`
      ring.style.top = `${spot.y + spot.height / 2}px`
      ring.style.background = 'none'
      ring.style.borderColor = '#4f46e5'
      dot.after(ring)
      ring.animate([{ scale: 0.6, opacity: 1 }, { scale: 2, opacity: 0 }], 450).onfinish = () => ring.remove()
      // Sai da frente do que acabou de aparecer.
      dot.leaving = setTimeout(() => { dot.style.opacity = '0' }, 450)
      if (element.disabled) throw new Error(`Botão desligado: ${element.textContent}`)
      element.focus({ preventScroll: true })
      element.click()
    })
    await pause(wait)
  }
  return {
    frame,
    click,
    button: (name, exact = true) => frame.getByRole('button', { name, exact }),
    type: async (locator, text, { delay = 30, enter = false } = {}) => {
      await click(locator, 80)
      await locator.fill('')
      await locator.pressSequentially(text, { delay })
      if (enter) await locator.press('Enter')
      await pause(80)
    },
  }
}

/** Tempo para ler a legenda antes de a tela começar a se mexer. */
const READ = 1100

async function play(page, chapter) {
  const stage = (name, ...args) => page.evaluate(([fn, values]) => window[fn](...values), [name, args])
  const say = async (title, detail) => {
    await stage('say', title, detail)
    await pause(READ)
  }
  const tv = device(page.frame({ name: 'tv' }), false)
  const phone = device(page.frame({ name: 'phone' }), true)
  const score = (name) => tv.frame.getByRole('button', { name: new RegExp(`^${name}`) }).last()

  // ── Times ──
  await chapter('intro')
  await pause(3200)
  await stage('wash', '#4f46e5')
  await stage('say', 'Monte os times', 'Escreva os nomes ou deixe o jogo sortear.')
  await stage('place', 'close')
  await stage('openCurtain')
  await chapter('setup')
  await pause(READ)
  const player = tv.frame.getByPlaceholder('Nome do jogador e Enter')
  await tv.type(tv.frame.getByLabel('Nome do time 1'), 'Pipoca', { delay: 60 })
  await tv.type(player.nth(0), 'Ana, Leo', { delay: 60, enter: true })
  await pause(300)
  await tv.type(tv.frame.getByLabel('Nome do time 2'), 'Guaraná', { delay: 60 })
  await tv.type(player.nth(1), 'Bia, Rui', { delay: 60, enter: true })
  await pause(700)

  // ── Filmes ──
  await stage('wash', '#0f766e')
  await stage('say', 'Escreva à mão', 'O filme, a pergunta, a resposta e quantos pontos vale.')
  await chapter('films')
  await tv.click(tv.button('Escolher filmes'), 1100)
  await tv.type(tv.frame.getByLabel('Nome do filme', { exact: true }), 'Titanic', { delay: 70, enter: true })
  await pause(700)
  await tv.click(tv.button('Adicionar perguntas em Titanic'), 800)
  const field = (name) => tv.frame.getByLabel(name, { exact: true }).last()
  const write = async (question, answer, points) => {
    await tv.type(field('Pergunta'), question, { delay: 45 })
    await pause(250)
    await tv.type(field('Resposta'), answer, { delay: 55 })
    await pause(250)
    await tv.type(field('Pontos'), points, { delay: 120 })
    await pause(800)
  }
  await write('Em que oceano o navio afunda?', 'Atlântico', '10')
  await tv.click(tv.button('Adicionar pergunta'), 500)
  await write('Quem interpreta Jack?', 'Leonardo DiCaprio', '20')
  await stage('place', 'tv')
  await say('Ou cole uma lista', 'Texto pronto ou arquivo: entra tudo de uma vez.')
  await tv.click(tv.button('Colar texto'), 700)
  const paste = tv.frame.getByLabel('Colar perguntas').last()
  await tv.click(paste, 200)
  await paste.fill(QUESTIONS)
  await pause(2000)
  await tv.click(tv.button('Adicionar ao quadro'), 1500)
  await tv.click(tv.button('Começar partida'), 1200)

  // ── Perguntas ──
  await stage('wash', '#c2410c')
  await say('Escolha uma carta', 'Quanto mais pontos, mais difícil.')
  await chapter('question')
  await tv.click(tv.button('Titanic, 20 pontos'), 1800)
  await tv.click(tv.button('Iniciar tempo'), 1800)
  await tv.click(tv.button('Mostrar resposta'), 1700)
  await say('Acertou? Pontos na hora.', 'E a vez passa sozinha para o outro time.')
  await tv.click(score('Acertou'), 3000)
  await say('Ou deixe sortear', 'O jogo escolhe a carta por você.')
  await tv.click(tv.button('Sortear pergunta'), 0)
  await tv.frame.getByTestId('question-text').waitFor()
  await pause(1500)
  await tv.click(tv.button('Mostrar resposta'), 1000)
  await say('Errou? O outro time ganha.', 'Metade dos pontos. Também dá para anular ou dividir.')
  await tv.click(score('Errou'), 2800)
  await say('Tocou errado?', 'Desfazer devolve os pontos e a vez.')
  await tv.click(tv.frame.getByRole('navigation').getByRole('button', { name: 'Desfazer' }), 2000)

  // ── Celular ──
  await stage('wash', '#0e7490')
  await say('O celular vira o controle', 'Aponte a câmera para o código e pronto.')
  await chapter('remote')
  await tv.click(tv.button('Menu'), 900)
  // Quem apontar a câmera para o vídeo chega ao site, não ao servidor da gravação.
  const site = await QRCode.toDataURL(`https://${ADDRESS}`, { width: 560, margin: 2 })
  await tv.click(tv.button('Controlar pelo celular'), 0)
  const code = tv.frame.getByAltText('Código para controlar a partida pelo celular')
  await code.evaluate((image, src) => { image.src = src }, site)
  await pause(2200)
  const room = await page.evaluate(() => JSON.parse(sessionStorage.getItem('trivia-remote-room')).code)
  await phone.frame.goto(`${BASE}/remote#${room}`)
  const handset = device(page.frame({ name: 'phone' }), true)
  await stage('place', 'duo')
  await handset.frame.getByTestId('remote-active').waitFor()
  await pause(2000)
  await handset.click(handset.button('Sortear'), 0)
  await handset.frame.getByTestId('remote-question').waitFor()
  await say('A resposta, só para você', 'Quem conduz confere antes de mostrar na TV.')
  await handset.click(handset.button('Ver resposta só aqui'), 2400)
  await handset.click(handset.button('Mostrar na TV'), 1900)
  await handset.click(handset.button(/^Acertou/), 2700)

  // ── Mímica ──
  await stage('wash', '#7e22ce')
  await say('Hora da mímica', 'Escreva a lista. A palavra aparece só no celular.')
  await chapter('mimica')
  await handset.click(handset.button('Mímica'), 1100)
  await handset.click(handset.button('Criar lista'), 800)
  const list = handset.frame.getByRole('textbox')
  await handset.click(list, 150)
  await list.pressSequentially('Andar de camelo\nKing Kong', { delay: 55 })
  await pause(700)
  await handset.click(handset.button('Guardar'), 1100)
  await handset.click(handset.button(/^Mostrar palavra/), 2200)
  await handset.click(handset.button('Iniciar tempo'), 2400)
  await handset.click(handset.button(/^Acertou/), 2200)
  await handset.click(handset.button('Voltar ao quadro'), 1000)

  // ── Turma ──
  await stage('wash', '#15803d')
  await say('A turma participa', 'Cada um avalia a pergunta pelo próprio celular.')
  await chapter('audience')
  await tv.click(tv.button('Menu'), 900)
  await tv.click(tv.button('Abrir para a turma'), 0)
  await tv.frame.getByAltText('Código para a turma avaliar as perguntas pelo celular').evaluate((image, src) => { image.src = src }, site)
  await pause(1900)
  const crowd = await page.evaluate(() => JSON.parse(sessionStorage.getItem('trivia-audience-room')).code)
  await phone.frame.goto(`${BASE}/turma#${crowd}`)
  // Quem avalia é do time que não está na vez.
  const turn = await tv.frame.getByTitle('Ver a ordem das jogadas').innerText()
  const rater = /\b(Ana|Leo)\b/.test(turn.split('Depois')[0]) ? 'Bia' : 'Ana'
  await handset.click(handset.button(rater), 1100)
  await tv.click(tv.frame.getByRole('dialog').getByRole('button', { name: 'Fechar' }), 500)
  await tv.click(tv.button('Shrek, 10 pontos'), 1500)
  await handset.click(handset.button('Boa pergunta'), 1500)
  await say('Quem conduz ganha nota', 'De 0 a 10, só no placar final. A resposta vale de viva voz.')
  await tv.click(score('Acertou'), 2300)
  await phone.frame.goto(`${BASE}/remote#${room}`)

  // ── Mais opções ──
  await stage('wash', '#a16207')
  await stage('place', 'tv')
  await say('A ordem é sua', 'Alguém saiu ou quer jogar antes? Mude ali mesmo.')
  await chapter('extras')
  await tv.click(tv.frame.getByTitle('Ver a ordem das jogadas'), 1400)
  await tv.click(tv.button('Editar ordem'), 1100)
  await tv.click(tv.frame.getByRole('button', { name: /^Atrasar / }).first(), 1300)
  await tv.click(tv.button('Salvar ordem'), 1000)
  await tv.click(tv.button('Confirmar'), 1400)
  await say('Que filme ver depois?', 'Cada um indica o seu e a roleta decide.')
  await tv.click(tv.button('Menu'), 800)
  await tv.click(tv.button('Roleta de filmes'), 900)
  for (const film of ['Duna', 'Shrek', 'Matrix']) {
    await tv.type(tv.frame.getByPlaceholder('Nome do filme e Enter'), film, { delay: 60, enter: true })
  }
  await pause(600)
  await tv.click(tv.button('Girar'), 0)
  await tv.frame.getByText('Filme sorteado').waitFor({ timeout: 15_000 })
  await pause(1700)
  await tv.click(tv.button('Fechar'), 500)

  // ── Aposta ──
  await stage('wash', '#b45309')
  await say('Aposta final', 'Uma última pergunta para virar o jogo.')
  await chapter('bet')
  await tv.click(tv.button('Menu'), 800)
  await tv.click(tv.button('Aposta final'), 1700)
  const bet = tv.frame.getByRole('dialog', { name: 'Aposta final' })
  await tv.click(bet.getByRole('button', { name: 'Shrek' }), 1300)
  await tv.click(bet.getByRole('button', { name: /^Apostar tudo/ }).first(), 700)
  await tv.click(bet.getByRole('button', { name: /^Apostar tudo/ }).last(), 1100)
  await tv.click(bet.getByRole('button', { name: 'Ver a pergunta' }), 2200)
  await tv.click(bet.getByRole('button', { name: 'Mostrar resposta' }), 1400)
  await tv.click(bet.getByRole('button', { name: 'Errou' }).first(), 700)
  await tv.click(bet.getByRole('button', { name: 'Acertou' }).last(), 1000)
  await tv.click(bet.getByRole('button', { name: 'Fechar aposta' }), 2300)

  // ── Placar ──
  await stage('wash', '#be123c')
  await stage('place', 'duo')
  await say('O suspense é seu', 'O placar final só aparece quando você mandar.')
  await chapter('final')
  await handset.click(handset.button('Placar final'), 1400)
  await handset.click(handset.button('Mostrar resultado'), 1000)
  await stage('place', 'tv')
  await pause(4200)

  // ── Temas ──
  await stage('wash', '#4338ca')
  await stage('say', '60 temas para a noite', 'Países, festas, filmes e mundos de jogo.')
  await chapter('themes')
  await tv.click(tv.button('Voltar ao quadro'), 600)
  // A lista de temas fica invisível: o que interessa é o quadro mudando.
  await tv.frame.addStyleTag({ content: '[role=dialog], div:has(> [role=dialog]), #pointer { opacity: 0 !important; animation: none !important }' })
  await tv.button('Menu').evaluate((element) => element.click())
  await tv.button('Tema').evaluate((element) => element.click())
  for (const theme of THEMES) {
    await tv.frame.locator(`button:has([data-theme-preview="${theme}"])`).first().evaluate((element) => element.click())
    await pause(1500)
  }
  await stage('card', 'Trivia', 'Jogue no navegador ou instale no celular. Não precisa de conta.', ADDRESS)
  await chapter('end')
  await pause(4200)
}

async function prepare(page) {
  await page.goto(`${BASE}/scripts/promo-stage.html`)
  await page.evaluate(() => {
    localStorage.setItem('trivia-theme-mode', 'light')
    localStorage.setItem('trivia-pace', 'bold')
  })
  const tv = page.frame({ name: 'tv' })
  await tv.goto(BASE)
  await tv.getByRole('link', { name: 'Nova partida' }).evaluate((link) => link.click())
  await tv.getByLabel('Nome do time 1').waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await pause(1500)
}

async function record(browser) {
  const context = await browser.newContext({ viewport: SIZE, locale: 'pt-BR' })
  await context.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort())
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const frames = mkdtempSync(join(tmpdir(), 'trivia-promo-'))
  const shots = []
  const marks = []
  try {
    await prepare(page)
    const cdp = await context.newCDPSession(page)
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined)
      const file = `${String(shots.length).padStart(5, '0')}.jpg`
      writeFileSync(join(frames, file), Buffer.from(data, 'base64'))
      shots.push({ file, at: metadata.timestamp })
    })
    await page.evaluate(() => window.card('Trivia', 'Perguntas e mímica para a sua noite de cinema.'))
    if (!REHEARSAL) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: SIZE.width, maxHeight: SIZE.height })
    await play(page, async (id) => { marks.push({ id, at: Date.now() / 1000 }) })
    if (!REHEARSAL) await cdp.send('Page.stopScreencast')
    if (errors.length) throw new Error(`Erros na página: ${errors.join(' | ')}`)
    if (REHEARSAL) return

    let seconds = 0
    const end = Date.now() / 1000
    const list = []
    const chapters = []
    shots.forEach(({ file, at }, index) => {
      while (marks.length && marks[0].at <= (shots[index + 1]?.at ?? end)) {
        chapters.push({ id: marks.shift().id, start: Number(seconds.toFixed(1)) })
      }
      const length = Math.min(LONGEST_STILL, Math.max(0.005, (shots[index + 1]?.at ?? end) - at))
      list.push(`file '${file}'\nduration ${length.toFixed(4)}`)
      seconds += length
    })
    writeFileSync(join(frames, 'list.txt'), [...list, `file '${shots.at(-1).file}'`].join('\n'))
    const encode = (args) => {
      const { status, stderr } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args])
      if (status !== 0) throw new Error(String(stderr))
    }
    const video = join(OUT, 'trivia.mp4')
    encode(['-f', 'concat', '-i', join(frames, 'list.txt'), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow',
      '-crf', '29', '-tune', 'animation', '-movflags', '+faststart', '-an', '-map_metadata', '-1', video])
    encode(['-ss', '2.6', '-i', video, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '5', join(OUT, 'trivia.jpg')])
    writeFileSync(CHAPTERS, `${JSON.stringify(chapters, null, 2)}\n`)
    console.log(`${seconds.toFixed(1)} s, ${(shots.length / seconds).toFixed(0)} quadros por segundo`)
    console.log(chapters.map(({ id, start }) => `${id} ${start}`).join(' · '))
  } catch (error) {
    await page.screenshot({ path: join(tmpdir(), 'trivia-promo-erro.png') }).catch(() => undefined)
    throw error
  } finally {
    await context.close()
    rmSync(frames, { recursive: true })
  }
}

mkdirSync(OUT, { recursive: true })
const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  stdio: 'ignore',
  detached: true,
})
try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await fetch(BASE).then(({ ok }) => ok, () => false)) break
    await pause(250)
  }
  const browser = await chromium.launch()
  await record(browser).finally(() => browser.close())
} finally {
  process.kill(-server.pid)
}
