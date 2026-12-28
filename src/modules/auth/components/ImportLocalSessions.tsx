import { ChevronDown, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { isSupabaseConfigured } from '../../../shared/services/supabase.client'
import { countTotalTiles } from '../../game/domain/board.utils'
import { LocalSessionRepository } from '../../game/infrastructure/local-session.repository'
import { createSessionRepository } from '../../game/infrastructure/repository.factory'
import type { SessionRecord } from '../../game/infrastructure/session.repository'
import { importLocalSession, listNormalizedGames, type NormalizedGameSummary } from '../services/normalized-history.service'
import { formatGameDate } from '../utils/format-game-date'

function loadAllLocalRecords(): SessionRecord[] {
  const local = new LocalSessionRepository()
  const onlineCache = createSessionRepository('online')

  const localHistory = local.loadSessionHistory()
  const onlineHistory = onlineCache.loadSessionHistory()
  const localActive = local.loadActiveSession()
  const onlineActive = onlineCache.loadActiveSession()

  const seen = new Set<string>()
  const records: SessionRecord[] = []

  const addRecord = (r: SessionRecord | null) => {
    if (!r || seen.has(r.metadata.id)) return
    seen.add(r.metadata.id)
    records.push(r)
  }

  // Inclui a sessão ativa primeiro (mais recente)
  addRecord(localActive)
  addRecord(onlineActive)

  // Depois o histórico — carrega cada uma pelo id
  for (const meta of [...localHistory, ...onlineHistory]) {
    if (seen.has(meta.id)) continue
    // Tenta local primeiro, depois online-cache
    const session = local.loadSession(meta.id) ?? onlineCache.loadSession(meta.id)
    if (session) {
      seen.add(meta.id)
      records.push({ metadata: meta, session })
    }
  }

  return records
}

type ImportLocalSessionsProps = {
  user: User
  onHistoryRefresh: (entries: NormalizedGameSummary[]) => void
}

/** Leva para a conta as partidas guardadas neste aparelho. */
export function ImportLocalSessions(props: ImportLocalSessionsProps) {
  return isSupabaseConfigured() ? <ImportLocalSessionsInner {...props} /> : null
}

function ImportLocalSessionsInner({ user, onHistoryRefresh }: ImportLocalSessionsProps) {
  const { t, i18n } = useTranslation(['auth', 'common'])
  const [records, setRecords] = useState<SessionRecord[]>([])
  // Evita importar a mesma partida duas vezes.
  const [importedIds, setImportedIds] = useState<ReadonlySet<string>>(new Set())
  const [formOpenId, setFormOpenId] = useState<string | null>(null)
  const [importingId, setImportingId] = useState<string | null>(null)
  const [errorById, setErrorById] = useState<Record<string, string>>({})

  useEffect(() => setRecords(loadAllLocalRecords()), [])

  const unimported = records.filter((r) => !importedIds.has(r.metadata.id))

  const handleImport = useCallback(
    async (record: SessionRecord, emailsByClientId: Record<string, string>) => {
      setImportingId(record.metadata.id)
      setErrorById((prev) => {
        const next = { ...prev }
        delete next[record.metadata.id]
        return next
      })

      const result = await importLocalSession(record, {
        emailsByClientId,
        selfProfileId: user.id,
      })

      setImportingId(null)

      if (result.error) {
        setErrorById((prev) => ({ ...prev, [record.metadata.id]: result.error! }))
        return
      }

      setImportedIds((prev) => new Set([...prev, record.metadata.id]))
      setFormOpenId(null)

      // Recarrega histórico
      try {
        const entries = await listNormalizedGames()
        onHistoryRefresh(entries)
      } catch {
        // Não bloqueia o feedback de sucesso
      }
    },
    [user.id, onHistoryRefresh],
  )

  if (unimported.length === 0 && importedIds.size === 0) return null

  return (
    <details className="group mt-6 border-t border-line pt-2" aria-label={t('localImport.sectionTitle')}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-lg font-bold">
        {t('localImport.sectionTitle')}
        <ChevronDown size={18} className="shrink-0 text-soft transition-transform group-open:rotate-180" />
      </summary>
      {importedIds.size ? (
        <p role="status" className="py-2 text-good">
          {unimported.length ? t('localImport.success') : t('localImport.allImported')}
        </p>
      ) : null}
      <ul className="divide-y divide-line">
        {unimported.map((record) => {
          const { id, name, lastModified } = record.metadata
          const { teams, board } = record.session
          return (
            <li key={id} className="py-2">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="text-sm text-soft">
                    {t('localImport.summary', {
                      date: formatGameDate(lastModified, i18n.resolvedLanguage ?? i18n.language),
                      teams: t('entities.team', { ns: 'common', count: teams.length }),
                      questions: t('entities.question', { ns: 'common', count: countTotalTiles(board) }),
                    })}
                  </p>
                </div>
                {formOpenId === id ? null : (
                  <Button
                    variant="secondary"
                    disabled={importingId === id}
                    aria-label={t('localImport.importSession', { name })}
                    onClick={() => setFormOpenId(id)}
                  >
                    {t('localImport.import')}
                  </Button>
                )}
              </div>
              {errorById[id] ? <p role="alert" className="mt-1 text-sm text-bad">{errorById[id]}</p> : null}
              {formOpenId === id ? (
                <ImportForm
                  record={record}
                  importing={importingId === id}
                  onConfirm={(emails) => void handleImport(record, emails)}
                  onCancel={() => setFormOpenId(null)}
                />
              ) : null}
            </li>
          )
        })}
      </ul>
    </details>
  )
}

type ImportFormProps = {
  record: SessionRecord
  importing: boolean
  onConfirm: (emailsByClientId: Record<string, string>) => void
  onCancel: () => void
}

function ImportForm({ record, importing, onConfirm, onCancel }: ImportFormProps) {
  const { t } = useTranslation(['auth', 'common'])
  const [emails, setEmails] = useState<Record<string, string>>({})

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onConfirm(Object.fromEntries(
      Object.entries(emails)
        .map(([id, email]) => [id, email.trim()])
        .filter(([, email]) => email),
    ))
  }

  return (
    <form onSubmit={submit} className="mt-2 grid gap-2">
      {record.session.participants.length ? (
        <p className="text-sm text-soft">{t('localImport.participantEmails')}</p>
      ) : null}
      {record.session.participants.map(({ id, name }) => (
        <label key={id} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate font-medium">{name}</span>
          <input
            type="email"
            placeholder={t('localImport.emailPlaceholder')}
            value={emails[id] ?? ''}
            onChange={(event) => setEmails((current) => ({ ...current, [id]: event.target.value }))}
            className="field min-w-0"
          />
        </label>
      ))}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onCancel} disabled={importing}>{t('actions.cancel', { ns: 'common' })}</Button>
        <Button type="submit" disabled={importing}>
          {importing ? <Loader2 size={18} className="animate-spin" /> : null}
          {importing ? t('localImport.importing') : t('localImport.import')}
        </Button>
      </div>
    </form>
  )
}
