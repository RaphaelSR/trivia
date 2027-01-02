/**
 * Refaz os ícones do app instalado e as imagens que a loja do navegador mostra.
 *
 *   node scripts/make-app-icons.mjs
 *
 * Sobe um servidor próprio, sem Supabase.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const PORT = 5219
const BASE = `http://127.0.0.1:${PORT}`
const OUT = 'public/icons'
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const MARK = readFileSync('public/favicon.svg', 'utf8')
/** Sem cantos redondos: iPhone e Android recortam o ícone do jeito deles. */
const SQUARE = MARK.replace(' rx="8"', '')

async function icon(browser, name, size, svg, scale = 1) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>*{margin:0}body{background:${svg === SQUARE ? '#4338ca' : 'transparent'}}svg{display:block;width:${size}px;height:${size}px;transform:scale(${scale})}</style>${svg}`)
  await page.screenshot({ path: `${OUT}/${name}.png`, omitBackground: true })
  await page.close()
}

async function openDemo(page) {
  await page.goto(BASE)
  await page.evaluate(() => localStorage.setItem('trivia-theme-mode', 'light'))
  await page.goto(`${BASE}/control?mode=demo`)
  await page.getByTestId('active-player').waitFor()
}

mkdirSync(OUT, { recursive: true })
const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }, stdio: 'ignore', detached: true,
})
try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await fetch(BASE).then(({ ok }) => ok, () => false)) break
    await pause(250)
  }
  const browser = await chromium.launch()
  await icon(browser, 'icon-192', 192, MARK)
  await icon(browser, 'icon-512', 512, MARK)
  await icon(browser, 'icon-maskable-512', 512, SQUARE, 0.9)
  await icon(browser, 'apple-touch-icon', 180, SQUARE)

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'pt-BR' })
  await context.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort())
  const tv = await context.newPage()
  await openDemo(tv)
  await pause(1500)
  await tv.screenshot({ path: `${OUT}/screen-wide.jpg`, type: 'jpeg', quality: 78 })
  await tv.getByRole('button', { name: 'Menu' }).click()
  await tv.getByRole('button', { name: 'Controlar pelo celular' }).click()
  await tv.getByAltText('Código para controlar a partida pelo celular').waitFor()
  const room = await tv.evaluate(() => JSON.parse(sessionStorage.getItem('trivia-remote-room')).code)
  // Canal entre abas: os dois aparelhos precisam estar no mesmo contexto.
  const phone = await context.newPage()
  const cdp = await context.newCDPSession(phone)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await phone.goto(`${BASE}/remote#${room}`)
  await phone.getByTestId('remote-active').waitFor()
  await pause(800)
  // O Playwright cortaria na altura da janela; o navegador fotografa a tela inteira.
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 78 })
  writeFileSync(`${OUT}/screen-phone.jpg`, Buffer.from(data, 'base64'))
  await browser.close()
} finally {
  process.kill(-server.pid)
}
