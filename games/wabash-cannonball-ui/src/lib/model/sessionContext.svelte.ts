import { createGameSessionContext } from '@tabletop/frontend-components'
import { WabashGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<WabashGameSession>()

export function setGameSession(session: WabashGameSession) {
    setContext(session)
}

export function getGameSession(): WabashGameSession {
    return getContext()
}
