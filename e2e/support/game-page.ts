import type { Page } from '@playwright/test'
import type { SessionRecord } from '../../src/modules/game/infrastructure/session.repository'

export type Outcome = 'Acertou' | 'Parcial' | 'Errou' | 'Anular'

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
    return Number(await this.page.locator(`[data-team="${team}"] [data-testid="score-value"]`).innerText())
  }

  activePlayer(): Promise<string> {
    return this.page.getByTestId('active-player').innerText()
  }

  async openCard(index = 0): Promise<number> {
    const card = this.availableCards().nth(index)
    const points = Number(await card.innerText())
    await card.click()
    await this.page.getByTestId('question-text').waitFor()
    return points
  }

  async revealAnswer() {
    await this.page.getByRole('button', { name: 'Mostrar resposta' }).click()
    await this.page.getByTestId('answer-text').waitFor()
  }

  async applyOutcome(outcome: Outcome) {
    // O jogo ignora o segundo clique de um duplo clique ao abrir a carta.
    await this.page.waitForTimeout(400)
    await this.page.getByRole('button', { name: new RegExp(`^${outcome}`) }).click()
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

  async undo() {
    await this.page.getByRole('navigation').getByRole('button', { name: 'Desfazer' }).click()
  }

  async drawRandomCard() {
    await this.page.getByRole('button', { name: 'Sortear pergunta' }).click()
  }

  async showFinalScore() {
    await this.page.getByRole('button', { name: 'Ver resultado' }).click()
    await this.page.getByRole('button', { name: 'Mostrar resultado' }).click()
  }

  async openMenu(item: string) {
    await this.page.getByRole('button', { name: 'Menu', exact: true }).click()
    await this.page.getByRole('button', { name: item, exact: true }).click()
  }

  async exit() {
    await this.openMenu('Sair da partida')
  }

  /** Vai do passo dos times para o dos filmes. */
  nextButton() {
    return this.page.getByRole('button', { name: 'Escolher filmes' })
  }

  startButton() {
    return this.page.getByRole('button', { name: 'Começar partida' })
  }

  /** Preenche os dois times que a preparação já traz abertos. */
  async setupTeams(teams: Array<{ name: string; players: string[] }>) {
    for (const [index, team] of teams.entries()) {
      await this.page.getByLabel(`Nome do time ${index + 1}`).fill(team.name)
      const input = this.page.getByPlaceholder('Nome do jogador e Enter').nth(index)
      for (const player of team.players) {
        await input.fill(player)
        await input.press('Enter')
      }
    }
  }

  async importQuestions(file: string) {
    await this.nextButton().click()
    await this.page.getByTestId('questions-file').setInputFiles(file)
  }
}
