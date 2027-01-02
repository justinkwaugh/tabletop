import { createGameSessionContext } from '@tabletop/frontend-components'
import { StreetcarGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<StreetcarGameSession>()

export function setGameSession(session: StreetcarGameSession) {
    setContext(session)
}

export function getGameSession(): StreetcarGameSession {
    return getContext()
}
