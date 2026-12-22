import { createGameSessionContext } from '@tabletop/frontend-components'
import { DoppelkopfGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<DoppelkopfGameSession>()

export function setGameSession(session: DoppelkopfGameSession) {
    setContext(session)
}

export function getGameSession(): DoppelkopfGameSession {
    return getContext()
}
