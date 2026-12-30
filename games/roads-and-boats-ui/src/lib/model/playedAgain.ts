import {
    ActionSource,
    ExplorationHistory,
    GameEngine,
    unprocessed,
    type Game,
    type GameAction,
    type GameRuntime,
    type Visibility
} from '@tabletop/common'
import {
    HydratedRoadsAndBoatsGameState,
    heldUpBy,
    isEndPhase,
    rivals,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'
import { moverOf } from './ofTransporter.js'

type State = RoadsAndBoatsProjectedState

export type UndoTable = {
    readonly runtime: GameRuntime<State, HydratedRoadsAndBoatsGameState>
    readonly game: Game
    readonly state: State
    readonly perspective?: Visibility.Perspective
    readonly isPlanned?: (action: GameAction) => boolean
}

export type PlayedAgain = {
    readonly state: State
    readonly kept: readonly GameAction[]
    readonly without: ReadonlySet<string>
}

export type Barred = {
    readonly barredBy: GameAction
    /** They could do it only because the player had gone before them. */
    readonly waited?: boolean
}

export function isBarred(outcome: object | undefined): outcome is Barred {
    return outcome !== undefined && 'barredBy' in outcome
}

/**
 * Takes back everything from the first of `undone` on and plays again what others did. Of the
 * player's own that is what they did with other transporters than the one given, if any. One that
 * can no longer do what it did is left out from there on.
 */
export function playAgain(
    table: UndoTable,
    undone: readonly GameAction[],
    playerId: string,
    transporterId?: string
): PlayedAgain | Barred {
    const { runtime, game, state: present, perspective, isPlanned } = table
    const engine = new GameEngine(runtime)
    const played = undone.filter(
        (action) => action.source === ActionSource.User && !isPlanned?.(action)
    )
    const { state: before } = new ExplorationHistory(engine).undoThrough(present, undone)
    const without = new Set(transporterId === undefined ? [] : [transporterId])
    const kept: GameAction[] = []
    const early: GameAction[] = []
    let state = before
    for (const action of played) {
        const mover = moverOf(action)
        const isOwn = action.playerId === playerId
        if (isOwn && transporterId === undefined) continue
        if (isOwn && mover !== undefined) {
            if (without.has(mover)) continue
            if (carriesOneOf(state, mover, without)) {
                without.add(mover)
                continue
            }
        }
        if (!isOwn && endsBefore(playerId, action, state)) early.push(action)
        try {
            state = play(engine, table, action, state)
        } catch {
            if (!isOwn) {
                const holders = heldUpBy({ engine, game, state, perspective }, action)
                return { barredBy: action, waited: holders.includes(playerId) }
            }
            if (mover !== undefined) without.add(mover)
            continue
        }
        if (isOwn) kept.push(action)
    }
    const waited = whoWaited(engine, table, { played, before, early }, playerId)
    return waited ? { barredBy: waited, waited: true } : { state, kept, without }
}

// Whoever is left out while on board had gone ashore the first time.
export function carriesOneOf(
    { transporters }: State,
    carrierId: string,
    passengerIds: ReadonlySet<string>
): boolean {
    return transporters.some(({ id, aboard }) => aboard === carrierId && passengerIds.has(id))
}

// Whoever ends a phase early gives up what they waited for, which the rules let them do at any time.
function whoWaited(
    engine: GameEngine<State, HydratedRoadsAndBoatsGameState>,
    table: UndoTable,
    {
        played,
        before,
        early
    }: { played: readonly GameAction[]; before: State; early: readonly GameAction[] },
    playerId: string
): GameAction | undefined {
    if (early.length === 0) return undefined
    let state = before
    for (const action of played) {
        if (early.includes(action) && !endsBefore(playerId, action, state)) return action
        state = play(engine, table, action, state)
    }
    return undefined
}

function endsBefore(playerId: string, action: GameAction, state: State): boolean {
    return (
        isEndPhase(action) &&
        rivals(new HydratedRoadsAndBoatsGameState(state), action.playerId).includes(playerId)
    )
}

function play(
    engine: GameEngine<State, HydratedRoadsAndBoatsGameState>,
    { game, perspective }: UndoTable,
    action: GameAction,
    state: State
): State {
    return engine.execute({ action: unprocessed(action), state, game, perspective }).updatedState
}
