import { askToInstall, installWay, startInstallService, subscribeInstall } from '@/shared/services/install.service'

const agent = (userAgent: string, touch = 0) => {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true })
  Object.defineProperty(navigator, 'maxTouchPoints', { value: touch, configurable: true })
}
const standalone = (matches: boolean) => { window.matchMedia = jest.fn().mockReturnValue({ matches }) as never }

describe('instalação do app', () => {
  beforeEach(() => standalone(false))

  it.each([
    ['ios', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/27.0 Mobile Safari/604.1', 5],
    ['ios', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/27.0 Safari/605.1.15', 5],
    ['mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/27.0 Safari/605.1.15', 0],
    ['android', 'Mozilla/5.0 (Android 16; Mobile; rv:140.0) Firefox/140.0', 5],
    [null, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/140.0', 0],
  ] as const)('%s: escolhe o caminho pelo navegador', (way, userAgent, touch) => {
    agent(userAgent, touch)
    expect(installWay()).toBe(way)
  })

  it('não oferece nada dentro do app instalado', () => {
    agent('Mozilla/5.0 (iPhone)', 5)
    standalone(true)
    expect(installWay()).toBeNull()
  })

  it('usa o convite do navegador uma vez e some depois de instalar', async () => {
    agent('Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile Safari/537.36', 5)
    startInstallService()
    const listener = jest.fn()
    subscribeInstall(listener)
    const prompt = jest.fn().mockResolvedValue(undefined)
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'dismissed' }) })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(installWay()).toBe('prompt')

    await askToInstall()
    await askToInstall()
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(installWay()).toBe('android')

    window.dispatchEvent(new Event('appinstalled'))
    expect(installWay()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(3)
  })
})
