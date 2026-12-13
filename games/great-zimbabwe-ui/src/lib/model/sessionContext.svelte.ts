import { createGameSessionContext } from '@tabletop/frontend-components'
import { ZimbabweGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<ZimbabweGameSession>()

export function setGameSession(session: ZimbabweGameSession) {
    setContext(session)
}

export function getGameSession(): ZimbabweGameSession {
    return getContext()
}
