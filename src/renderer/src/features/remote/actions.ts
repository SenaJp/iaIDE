import { api } from '../../lib/api'
import { useStore } from '../../store'

/** Chats a paired device opens join the tabs, once per app, without moving the Mac's focus. */
export function startRemoteStream(): () => void {
  return api.on('remote:opened', ({ pty }) => useStore.getState().addRemoteTerminal(pty))
}
