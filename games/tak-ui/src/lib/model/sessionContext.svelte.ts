import { createGameSessionContext } from '@tabletop/frontend-components'
import { TakGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<TakGameSession>()

export function setGameSession(session: TakGameSession) {
    setContext(session)
}

export function getGameSession(): TakGameSession {
    return getContext()
}
