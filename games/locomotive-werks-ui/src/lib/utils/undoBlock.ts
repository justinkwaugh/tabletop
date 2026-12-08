import {
    ActionSource,
    PlayerUndoRestriction,
    playerUndoRestriction,
    startsUndoableMove,
    type GameAction
} from '@tabletop/common'
import { isAdjustMarket } from '@tabletop/locomotive-werks'

// What stops Undo reaching a move, as the greyed UNDO names it.
export enum UndoBlock {
    NewRound = 'new round',
    DieRolled = 'die rolled',
    OthersPlayed = 'others played'
}

// A move Undo could take back but for what was played since: its place in the actions, and what
// stops Undo reaching it, if anything does.
export type LastMove = { index: number; block?: UndoBlock }

// The platform reports only the first restriction it meets walking forward from the move, so the
// label scans everything played since, in this order: a Market Demands roll (a new round), any
// other revealed die (a Develop that rolled), then another player's action.
function blockSince(played: readonly GameAction[]): UndoBlock | undefined {
    if (played.some((action) => isAdjustMarket(action) && action.revealsInfo)) {
        return UndoBlock.NewRound
    }
    if (played.some((action) => action.revealsInfo)) {
        return UndoBlock.DieRolled
    }
    return undefined
}

// The player's last move and what stops Undo reaching it. A reason is given only when the
// platform's own check (`playerUndoRestriction`, which the server applies too) refuses the Undo.
// With no player, as in hotseat play, every seat may undo any seat's last move, and only a revealed
// die stops it.
export function lastMoveUndo(
    actions: readonly GameAction[],
    playerId?: string
): LastMove | undefined {
    if (playerId === undefined) {
        const index = actions.findLastIndex((action) => action.source === ActionSource.User)
        if (index < 0) {
            return undefined
        }
        const block = blockSince(actions.slice(index))
        return block ? { index, block } : { index }
    }
    const index = actions.findLastIndex((_, position) =>
        startsUndoableMove(actions, position, playerId)
    )
    if (index < 0) {
        return undefined
    }
    const played = actions.slice(index)
    const restriction = playerUndoRestriction(played, actions[index], playerId)
    if (restriction === undefined) {
        return { index }
    }
    if (restriction === PlayerUndoRestriction.CalledGame) {
        return undefined
    }
    return { index, block: blockSince(played) ?? UndoBlock.OthersPlayed }
}
