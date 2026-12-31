import { createGameSessionContext } from '@tabletop/frontend-components'
import { ZarcanaGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<ZarcanaGameSession>()

export function setGameSession(session: ZarcanaGameSession) {
    setContext(session)
}

export function getGameSession(): ZarcanaGameSession {
    return getContext()
}
