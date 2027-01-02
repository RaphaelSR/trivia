import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './support/test'

/** Roda sobre o build, que é o que se instala. */
async function openInstalled(page: Page) {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
}

test('o manifesto aponta só para arquivos que existem', async ({ page, request }) => {
  await page.goto('/')
  const link = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(link!)).json()
  expect(manifest).toMatchObject({ display: 'standalone', start_url: '/', scope: '/' })
  expect(manifest.icons.some(({ purpose }: { purpose: string }) => purpose === 'maskable')).toBe(true)
  const files: string[] = [...manifest.icons, ...manifest.screenshots].map(({ src }: { src: string }) => src)
  // Uma imagem com outro tamanho some da janela de instalação sem avisar.
  const sized = [...manifest.icons, ...manifest.screenshots].filter(({ sizes }: { sizes: string }) => sizes !== 'any')
  const real = await page.evaluate((list: string[]) => Promise.all(list.map(async (src) => {
    const { width, height } = await createImageBitmap(await (await fetch(src)).blob())
    return `${width}x${height}`
  })), sized.map(({ src }: { src: string }) => src))
  expect(real).toEqual(sized.map(({ sizes }: { sizes: string }) => sizes))
  files.push((await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!)
  for (const file of files) {
    const response = await request.get(file)
    expect(response.headers()['content-type'], file).toMatch(/^image\//)
  }
  for (const { url } of manifest.shortcuts) expect((await page.goto(url))?.ok()).toBe(true)
})

test('sem internet o app abre, joga e guarda a partida', async ({ page, context }) => {
  await openInstalled(page)
  await context.setOffline(true)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Nova partida' })).toBeVisible()

  // Telas que nunca foram abertas antes também precisam funcionar.
  await page.getByRole('link', { name: 'Experimentar com exemplo' }).click()
  await expect(page.getByTestId('active-player')).toBeVisible()
  await page.getByRole('button', { name: /^Sortear/ }).click()
  await expect(page.getByTestId('question-text')).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar resposta' }).click()
  // O jogo ignora pontuar logo após abrir a carta, como em um duplo toque.
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: /^Acertou/ }).click()
  await expect(page.getByTestId('question-text')).toHaveCount(0)

  // Recarregar numa rota interna abre a mesma página, não um erro do navegador.
  await page.goto('/control?mode=offline')
  await page.reload()
  await expect(page.getByLabel('Nome do time 1')).toBeVisible()
  await page.getByLabel('Nome do time 1').fill('Pipoca')
  await page.getByPlaceholder('Nome do jogador e Enter').first().fill('Ana')
  await page.getByPlaceholder('Nome do jogador e Enter').first().press('Enter')
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByLabel('Nome do time 1')).toHaveValue('Pipoca')
})

/** Serve o build como o site faz e deixa publicar uma versão nova no meio do teste. */
async function publishSite() {
  const root = 'node_modules/.cache/app-e2e'
  const types: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
  let release = 1
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://site').pathname
    const file = extname(path) && existsSync(join(root, path)) ? join(root, path) : join(root, 'index.html')
    let body: Buffer | string = readFileSync(file)
    if (file.endsWith('index.html')) body = String(body).replace('<head>', `<head><meta name="release" content="${release}">`)
    if (path === '/sw.js') body = String(body).replace(/const VERSION = '(\w+)'/, `const VERSION = '$1-${release}'`)
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'text/html', 'cache-control': 'max-age=600' })
    response.end(body)
  })
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}/`, publish: () => { release += 1 }, close: () => server.close() }
}

test('versão nova não entra com outra janela aberta e assume inteira ao abrir sozinha', async ({ page, context }) => {
  const site = await publishSite()
  const release = (where: Page) => where.locator('meta[name="release"]').getAttribute('content')
  await page.goto(site.url)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  site.publish()
  // Nesta visita ela só é baixada: página e programa continuam os da versão que abriu.
  await page.goto(site.url)
  expect(await release(page)).toBe('1')
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true)

  const match = await context.newPage()
  await match.goto(`${site.url}control?mode=demo`)
  await expect(match.getByTestId('active-player')).toBeVisible()
  await page.reload()
  await page.waitForTimeout(1_000)
  expect(await release(page)).toBe('1')
  expect(await release(match)).toBe('1')

  await match.close()
  await page.reload()
  await expect.poll(() => release(page)).toBe('2')
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Nova partida' })).toBeVisible()
  expect(await release(page)).toBe('2')
  site.close()
})
