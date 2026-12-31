import { createGameSessionContext } from '@tabletop/frontend-components'
import { ViraGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<ViraGameSession>()

export function setGameSession(session: ViraGameSession) {
    setContext(session)
}

export function getGameSession(): ViraGameSession {
    return getContext()
}
