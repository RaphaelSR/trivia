import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** Arquivos de `public/` que fazem parte do programa. */
const PUBLIC_FILES = [
  '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png',
]

/** Gera o `sw.js` com a lista exata dos arquivos deste build. */
export function serviceWorker(): Plugin {
  return {
    name: 'trivia-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const names = Object.keys(bundle).filter((name) => name.startsWith('assets/')).sort()
        const isProgram = (name: string) => /\.(js|css)$/.test(name) || /-latin-(ext-)?wght-.*\.woff2$/.test(name)
        const app = ['/', ...PUBLIC_FILES, ...names.filter(isProgram).map((name) => `/${name}`)]
        const media = names.filter((name) => !isProgram(name)).map((name) => `/${name}`)
        const template = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
        const page = bundle['index.html']
        const hash = createHash('sha256').update(template).update(JSON.stringify([app, media]))
        if (page?.type === 'asset') hash.update(page.source)
        for (const path of PUBLIC_FILES) hash.update(readFileSync(new URL(`../public${path}`, import.meta.url)))
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template
            .replace('__VERSION__', hash.digest('hex').slice(0, 12))
            .replace('__APP__', JSON.stringify(app))
            .replace('__MEDIA__', JSON.stringify(media)),
        })
      },
    },
  }
}
