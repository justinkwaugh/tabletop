import { createGameSessionContext } from '@tabletop/frontend-components'
import { KingsValleyGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<KingsValleyGameSession>()

export function setGameSession(session: KingsValleyGameSession) {
    setContext(session)
}

export function getGameSession(): KingsValleyGameSession {
    return getContext()
}
