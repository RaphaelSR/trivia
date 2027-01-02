import type { RemoteCommand, RemoteState } from '../domain/protocol'

export type RemoteScreenProps = {
  state: RemoteState
  receivedAt: number
  onSend: (command: RemoteCommand) => void
}
