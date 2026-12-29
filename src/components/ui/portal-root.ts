const PORTAL_ID = 'trivia-portal'

/** Todas as janelas abrem aqui, para a última aberta ficar sempre por cima. */
export function portalRoot(): HTMLElement {
  const existing = document.getElementById(PORTAL_ID)
  if (existing) return existing
  const root = document.createElement('div')
  root.id = PORTAL_ID
  document.body.appendChild(root)
  return root
}
