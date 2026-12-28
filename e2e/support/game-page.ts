import type { Page } from '@playwright/test'
import type { SessionRecord } from '../../src/modules/game/infrastructure/session.repository'

export type Outcome = 'Acertou' | 'Parcial' | 'Errou' | 'Sem pontos'

/**
 * Único lugar que conhece os textos e botões da interface. Quando uma tela
 * mudar, ajuste aqui: os cenários em *.spec.ts descrevem o jogo, não o layout.
 */
export class GamePage {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  async openDemo(options: { teams?: number; members?: number; questions?: number } = {}) {
    const params = new URLSearchParams({
      mode: 'demo',
      demoTeams: String(options.teams ?? 3),
      demoMembers: String(options.members ?? 3),
      demoQuestions: String(options.questions ?? 9),
    })
    await this.page.goto(`/control?${params}`)
    await this.availableCards().first().waitFor()
  }

  async openGame(mode: 'offline' | 'online' = 'offline') {
    await this.page.goto(`/control?mode=${mode}`)
  }

  async seedStorage(storage: Record<string, unknown>) {
    // Só na primeira carga: recarregar precisa enxergar o que o app gravou.
    await this.page.addInitScript((entries) => {
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      for (const [key, value] of Object.entries(entries)) {
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
      }
    }, storage)
  }

  gameStorage() {
    return this.page.evaluate(() => Object.fromEntries(
      Object.entries(localStorage).filter(([key]) => /session|checkpoint|pin/.test(key)).sort(),
    ))
  }

  activeRecord(mode: 'offline' | 'online' = 'offline') {
    return this.page.evaluate((key) => (
      JSON.parse(localStorage.getItem(key) ?? 'null')
    ), mode === 'online' ? 'trivia-online-active-session' : 'trivia-active-session') as Promise<SessionRecord | null>
  }

  availableCards() {
    return this.page.locator('.board-card[data-state="default"]')
  }

  answeredCards() {
    return this.page.locator('.board-card[data-state="answered"]')
  }

  async score(team: string): Promise<number> {
    const row = this.page.locator('div').filter({ hasText: new RegExp(`^\\d+º${team}\\d+$`) }).last()
    const text = await row.innerText()
    return Number(text.trim().split('\n').at(-1))
  }

  /** Nome de quem está jogando, pelas iniciais do primeiro avatar da faixa. */
  async activePlayer(): Promise<string> {
    const label = await this.page.getByRole('img', { name: /^Iniciais de/ }).first().getAttribute('aria-label')
    return label!.replace('Iniciais de ', '')
  }

  async openCard(index = 0): Promise<number> {
    const card = this.availableCards().nth(index)
    const points = Number(await card.locator('span').first().innerText())
    await card.click()
    return points
  }

  async revealQuestionAndAnswer() {
    await this.page.getByRole('button', { name: 'Revelar pergunta' }).click()
    await this.page.getByRole('button', { name: 'Revelar resposta' }).click()
  }

  async applyOutcome(outcome: Outcome) {
    await this.page.getByRole('button', { name: new RegExp(`^${outcome}`) }).click()
    await this.page.getByRole('button', { name: outcome === 'Sem pontos' ? 'Anular pergunta' : 'Aplicar pontuação' }).click()
    await this.page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  }

  async answerCard(outcome: Outcome = 'Acertou'): Promise<number> {
    const before = await this.answeredCards().count()
    const points = await this.openCard()
    await this.applyOutcome(outcome)
    await this.page.waitForFunction(
      (count) => document.querySelectorAll('.board-card[data-state="answered"]').length === count,
      before + 1,
    )
    return points
  }

  async continueSavedGame() {
    await this.page.getByRole('button', { name: 'Continuar esta partida' }).first().click()
    await this.page.getByRole('heading', { name: 'Como você quer começar?' }).waitFor({ state: 'hidden' })
  }

  async exit() {
    await this.page.getByRole('button', { name: 'Sair da partida' }).click()
  }

  async openInitialSetup() {
    await this.page.getByRole('button', { name: /^Configuração inicial/ }).click()
  }

  async drawRandomCard() {
    await this.page.getByRole('button', { name: /^Sortear pergunta/ }).click()
    await this.page.getByRole('button', { name: /^(Confirmar|Sortear)/ }).last().click()
  }

  /** Assistente completo: só os times são preenchidos. */
  async setupTeams(teams: Array<{ name: string; players: string[] }>) {
    const next = this.page.getByRole('button', { name: 'Continuar', exact: true })
    for (let step = 1; step <= 3; step += 1) await next.click()
    for (const [index, team] of teams.entries()) {
      await this.page.getByRole('button', { name: 'Adicionar time' }).click()
      await this.page.getByPlaceholder('Nome do time').nth(index).fill(team.name)
      for (const player of team.players) {
        const input = this.page.getByPlaceholder('Nome do participante').nth(index)
        await input.fill(player)
        await input.press('Enter')
      }
    }
    await next.click()
    await this.page.getByRole('button', { name: 'Finalizar' }).click()
  }

  async importLibrary(file: string) {
    await this.page.getByRole('button', { name: 'Importar', exact: true }).click()
    await this.page.locator('input[type="file"]').setInputFiles(file)
    await this.page.getByRole('button', { name: 'Importar filmes' }).click()
  }
}
