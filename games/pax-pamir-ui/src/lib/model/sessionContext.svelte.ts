import { createGameSessionContext } from '@tabletop/frontend-components'
import type { PaxGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<PaxGameSession>()

export function setGameSession(session: PaxGameSession) {
    setContext(session)
}

export function getGameSession(): PaxGameSession {
    return getContext()
}
