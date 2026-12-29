jest.mock('@/shared/services/supabase.client', () => ({
  isSupabaseConfigured: () => true,
  getSupabaseClient: jest.fn(),
}))

import { createCloudSessionSync } from '@/modules/game/infrastructure/cloud-session-sync'
import { pendingHistorySaves, trackHistorySave } from '@/modules/game/infrastructure/history-gate'
import { createEmptySession } from '@/modules/trivia/utils/createEmptySession'
import { getSupabaseClient } from '@/shared/services/supabase.client'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

it('a nuvem só recebe a partida nova depois de o histórico da anterior ser gravado', async () => {
  const rpc = jest.fn().mockResolvedValue({ error: null })
  ;(getSupabaseClient as jest.Mock).mockReturnValue({
    auth: { getSession: jest.fn().mockResolvedValue({ data: { session: { user: { id: 'u' } } } }) },
    rpc,
  })
  let finish!: () => void
  void trackHistorySave(new Promise<void>((resolve) => { finish = resolve }))

  const sync = createCloudSessionSync()
  sync.pushSnapshot(createEmptySession(), { title: 'Nova' })
  const flush = sync.flushNow()
  await settle()
  expect(rpc).not.toHaveBeenCalled()

  finish()
  await flush
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(pendingHistorySaves()).toBeNull()
  sync.dispose()
})
