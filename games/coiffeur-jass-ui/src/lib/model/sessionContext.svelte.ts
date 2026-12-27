import { createGameSessionContext } from '@tabletop/frontend-components'
import { CoiffeurJassGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<CoiffeurJassGameSession>()

export function setGameSession(session: CoiffeurJassGameSession) {
    setContext(session)
}

export function getGameSession(): CoiffeurJassGameSession {
    return getContext()
}
