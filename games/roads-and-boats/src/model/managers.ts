import { Good, countIn } from '../components/goods.js'
import { hasFactory } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf } from './land.js'
import { Phase } from './phases.js'
import type { TileId } from './tiles.js'

type State = HydratedRoadsAndBoatsGameState

export function managerProblem(state: State, playerId: string, tile: TileId): string | undefined {
    if (state.managed.includes(tile)) return 'A manager works there already'
    const managers = state
        .transportersOn(tile)
        .filter((transporter) => transporter.playerId === playerId)
        .flatMap(({ cargo }) => cargo.filter(({ good }) => good === Good.Manager))
    if (managers.length === 0) return 'You have no manager there'
    if (managers.every(({ fresh }) => fresh)) return 'A new manager works from the next turn on'
    if (isIdle(state, playerId, tile)) return 'Your manager does not work there this turn'
    return hasFactory(state, tile) ? undefined : 'There is no factory there'
}

function isIdle(state: State, playerId: string, tile: TileId): boolean {
    return state.idleManagers.some((idle) => idle.playerId === playerId && idle.tile === tile)
}

function isShared(state: State, playerId: string, tile: TileId): boolean {
    return state
        .transportersOn(tile)
        .some(
            (other) =>
                other.playerId !== playerId &&
                state.getPlayerState(other.playerId).phase === Phase.Production
        )
}

// Whoever shares the factories waits for the owners of managers there to say whether these work
// (designer, forum threads 3240376 and 3758406). In a plan nobody else is left to wait.
export function managersToAnnounce(state: State): { tile: TileId; playerId: string }[] {
    if (state.planner !== undefined) return []
    const owners = state.transporters
        .filter(({ cargo }) => countIn(cargo, Good.Manager) > 0)
        .map(({ playerId, place }) => ({ playerId, tile: tileOf(place) }))
    return owners.filter(
        ({ playerId, tile }, index) =>
            owners.findIndex((other) => other.playerId === playerId && other.tile === tile) ===
                index &&
            state.getPlayerState(playerId).phase === Phase.Production &&
            isShared(state, playerId, tile) &&
            managerProblem(state, playerId, tile) === undefined
    )
}

export function mustAnnounce(state: State, playerId: string, tiles?: readonly TileId[]): boolean {
    return managersToAnnounce(state).some(
        (owner) => owner.playerId === playerId && (tiles?.includes(owner.tile) ?? true)
    )
}
