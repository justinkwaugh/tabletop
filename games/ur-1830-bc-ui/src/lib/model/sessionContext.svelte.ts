import { createGameSessionContext } from '@tabletop/frontend-components'
import { UrGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<UrGameSession>()

export function setGameSession(session: UrGameSession) {
    setContext(session)
}

export function getGameSession(): UrGameSession {
    return getContext()
}
