import { createGameSessionContext } from '@tabletop/frontend-components'
import { FoodChainGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<FoodChainGameSession>()

export function setGameSession(session: FoodChainGameSession) {
    setContext(session)
}

export function getGameSession(): FoodChainGameSession {
    return getContext()
}
