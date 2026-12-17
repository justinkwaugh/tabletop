import { createGameSessionContext } from '@tabletop/frontend-components'
import { VoloGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<VoloGameSession>()

export function setGameSession(session: VoloGameSession) {
    setContext(session)
}

export function getGameSession(): VoloGameSession {
    return getContext()
}
