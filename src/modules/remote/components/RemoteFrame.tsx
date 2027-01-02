import type { ReactNode } from 'react'

/**
 * A tela inteira do celular, fora das barras do sistema. É `fixed` porque, sem um
 * fundo preso à tela, o iPhone desfoca o que fica perto da barra de status.
 */
export function RemoteFrame({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <div className="safe-x fixed inset-0 flex flex-col overflow-y-auto bg-ground pt-[env(safe-area-inset-top)] text-ink" aria-busy={busy}>
      {children}
    </div>
  )
}
