import { createGameSessionContext } from '@tabletop/frontend-components'
import { ZarkCityGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<ZarkCityGameSession>()

export function setGameSession(session: ZarkCityGameSession) {
    setContext(session)
}

export function getGameSession(): ZarkCityGameSession {
    return getContext()
}
