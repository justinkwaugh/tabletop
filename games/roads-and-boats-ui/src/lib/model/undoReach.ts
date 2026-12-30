import {
    ActionSource,
    ExplorationHistory,
    GameEngine,
    playerUndoRestriction,
    unprocessed,
    type Game,
    type GameAction,
    type GameRuntime,
    type Visibility
} from '@tabletop/common'
import {
    HydratedRoadsAndBoatsGameState,
    isEndPhase,
    rivals,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'

type Runtime = GameRuntime<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>

export type UndoTable = {
    readonly runtime: Runtime
    readonly game: Game
    readonly state: RoadsAndBoatsProjectedState
    readonly perspective?: Visibility.Perspective
    // Not played yet, so nothing of it was there the first time.
    readonly isPlanned?: (action: GameAction) => boolean
}

// What others did after an Action is done again once it is taken back. Where that is not possible
// any more, the Undo is refused. Returns the Actions that can be taken back, up to the last one that
// cannot. Each try plays all that others did again, so few are made: the next Undo, the longest,
// and between those a search that takes a longer Undo to be the more likely refused.
export function undoReach(
    table: UndoTable,
    actions: readonly GameAction[],
    playerId: string
): GameAction[] {
    const targets = targetsOf(actions, playerId)
    const isRefused = (target: number) => {
        const undone = actions.slice(targets[target])
        return undone.some(isBySomebodyElse) && !canTakeBack(table, undone, playerId)
    }
    const isBySomebodyElse = (action: GameAction) =>
        action.playerId !== undefined && action.playerId !== playerId

    let allowed = targets.length - 1
    if (allowed < 0) return [...actions]
    if (isRefused(allowed)) return actions.slice(targets[allowed] + 1)
    if (!isRefused(0)) return [...actions]
    let refused = 0
    while (allowed - refused > 1) {
        const middle = Math.floor((allowed + refused) / 2)
        if (isRefused(middle)) refused = middle
        else allowed = middle
    }
    return actions.slice(targets[refused] + 1)
}

// The player's own Actions, back to where the rules of Undo stop them.
function targetsOf(actions: readonly GameAction[], playerId: string): number[] {
    const targets: number[] = []
    for (let position = actions.length - 1; position >= 0; position--) {
        const action = actions[position]
        if (action.playerId !== playerId || action.source !== ActionSource.User) continue
        if (playerUndoRestriction(actions.slice(position), action, playerId)) break
        targets.unshift(position)
    }
    return targets
}

function canTakeBack(
    { runtime, game, state: present, perspective, isPlanned }: UndoTable,
    undone: readonly GameAction[],
    playerId: string
): boolean {
    const engine = new GameEngine(runtime)
    // Who ended their phase while the player could still have come before them.
    const heldUpIn = (state: RoadsAndBoatsProjectedState, actions: readonly GameAction[]) => {
        const heldUp: string[] = []
        for (const again of actions) {
            if (isEndPhase(again) && again.playerId !== playerId) {
                const before = new HydratedRoadsAndBoatsGameState(state)
                if (rivals(before, again.playerId).includes(playerId)) heldUp.push(again.id)
            }
            const action = unprocessed(again)
            state = engine.execute({ action, state, game, perspective }).updatedState
        }
        return heldUp
    }
    try {
        const { state, redo } = new ExplorationHistory(engine).undoThrough(present, undone)
        const heldUp = heldUpIn(state, redo)
        if (heldUp.length === 0) return true
        const first = undone.filter(
            (action) => action.source === ActionSource.User && !isPlanned?.(action)
        )
        const heldUpAtFirst = heldUpIn(state, first)
        return heldUp.every((id) => heldUpAtFirst.includes(id))
    } catch {
        return false
    }
}
