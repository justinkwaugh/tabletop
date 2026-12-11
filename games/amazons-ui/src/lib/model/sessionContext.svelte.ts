import { createGameSessionContext } from '@tabletop/frontend-components'
import { AmazonsGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<AmazonsGameSession>()

export function setGameSession(session: AmazonsGameSession) {
    setContext(session)
}

export function getGameSession(): AmazonsGameSession {
    return getContext()
}
