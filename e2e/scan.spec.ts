import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import QRCode from 'qrcode'
import { devices } from '@playwright/test'
import { expect, test } from './support/test'

const ROOM = 'c0ffee'.repeat(7).slice(0, 40)
const CAMERA = join('node_modules/.cache', 'camera-e2e.y4m')

/** Um vídeo de um quadro só: o que a câmera veria apontada para a TV. */
function filmQr(text: string, file: string) {
  const side = 640
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const dot = Math.floor((side * 0.7) / modules.size)
  const edge = Math.floor((side - dot * modules.size) / 2)
  const light = Buffer.alloc(side * side, 220)
  for (let y = 0; y < dot * modules.size; y += 1) {
    for (let x = 0; x < dot * modules.size; x += 1) {
      if (modules.get(Math.floor(y / dot), Math.floor(x / dot))) light[(y + edge) * side + x + edge] = 30
    }
  }
  const color = Buffer.alloc((side * side) / 2, 128)
  mkdirSync('node_modules/.cache', { recursive: true })
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${side} H${side} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), light, color]))
}
// O endereço do QR é outro de propósito: só o código pode ser usado.
filmQr(`https://outro-site.example/remote#${ROOM}`, CAMERA)

test.use({
  permissions: ['camera'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${CAMERA}`] },
})

test('app instalado lê o código da TV, controla e volta depois de fechado', async ({ game, page, context }) => {
  // A partida já nasce com o código que a câmera de mentira mostra.
  await page.addInitScript((code) => sessionStorage.setItem('trivia-remote-room', JSON.stringify({ code, game: 'demo:local-session' })), ROOM)
  await game.openDemo()
  await game.openMenu('Controlar pelo celular')

  const phone = await context.newPage()
  await phone.setViewportSize(devices['iPhone 13'].viewport)
  await phone.goto('/remote')
  await expect(phone.getByRole('button', { name: 'Voltar à última partida' })).toHaveCount(0)
  await phone.getByRole('button', { name: 'Ler código' }).click()
  await expect(phone.getByTestId('remote-active')).toBeVisible()
  expect(new URL(phone.url()).hostname).toBe('127.0.0.1')
  await phone.close()

  const again = await context.newPage()
  await again.goto('/remote')
  await again.getByRole('button', { name: 'Voltar à última partida' }).click()
  await expect(again.getByTestId('remote-active')).toBeVisible()

  // Desligado no notebook, o código guardado deixa de ser oferecido.
  await game.openMenu('Controlar pelo celular')
  await page.getByRole('button', { name: 'Desconectar' }).click()
  await expect(again.getByText('Controle desligado')).toBeVisible()
  await again.getByRole('link', { name: 'Ler outro código' }).click()
  await expect(again.getByRole('button', { name: 'Ler código' })).toBeVisible()
  await expect(again.getByRole('button', { name: 'Voltar à última partida' })).toHaveCount(0)
})

test('link colado entra na partida e texto qualquer é recusado', async ({ page }) => {
  await page.goto('/remote')
  await page.getByLabel('Ou cole o link da partida').fill('https://exemplo.com/outra-coisa')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toHaveText('Este código não é de uma partida do Trivia.')
  await page.getByLabel('Ou cole o link da partida').fill(`https://exemplo.com/remote#${ROOM}`)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText('Procurando a partida…')).toBeVisible()
  await page.getByRole('link', { name: 'Ler outro código' }).click()
  await expect(page.getByRole('button', { name: 'Ler código' })).toBeVisible()
})
