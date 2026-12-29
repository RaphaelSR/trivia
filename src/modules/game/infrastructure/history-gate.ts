/**
 * Gravar outra partida na nuvem arquiva a anterior, e só uma partida ativa leva
 * os convites aceitos para o histórico. Por isso a nuvem espera o histórico.
 */
const MAX_WAIT_MS = 10_000

const saving = new Set<Promise<unknown>>()

export function trackHistorySave<T>(save: Promise<T>): Promise<T> {
  saving.add(save)
  const done = () => { saving.delete(save) }
  save.then(done, done)
  return save
}

/** Null quando não há nada a esperar. Um histórico travado não segura a nuvem para sempre. */
export function pendingHistorySaves(): Promise<unknown> | null {
  if (!saving.size) return null
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    Promise.allSettled([...saving]),
    new Promise((resolve) => { timer = setTimeout(resolve, MAX_WAIT_MS) }),
  ]).finally(() => clearTimeout(timer))
}
