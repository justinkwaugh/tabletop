import { Visibility, type Color } from '@tabletop/common'
import { HydratedOathGameState } from '../model/gameState.js'
import { BoardSide, type BoardChoice } from '../model/chronicle.js'
import { MachineState } from '../definition/states.js'
import { OathRevision, isAtLeastOathRevision } from './revision.js'
import { applySetupDeal, resolveSetupDeal, takeChosenBoard } from './setup.js'

// R-1.9 — "Each player except the Chancellor, in turn order, chooses any Exile or Citizen board on
// its Chronicled side": a continued game's choice, from the chosen-boards revision.

/** The player the choice waits on: the first in turn order who has not chosen. */
export function nextBoardChooserId(state: HydratedOathGameState): string | undefined {
    return state.boardChoice?.waiting[0]
}

/** Whether this player has a board still to choose. */
export function isChoosingBoard(state: HydratedOathGameState, playerId: string): boolean {
    return state.boardChoice?.waiting.includes(playerId) ?? false
}

export function reasonCannotChooseBoard(
    state: HydratedOathGameState,
    playerId: string,
    color: Color | undefined
): string | undefined {
    const choice = state.boardChoice
    if (
        !choice ||
        state.machineState !== MachineState.ChooseBoard ||
        !isAtLeastOathRevision(state, OathRevision.ChosenBoards)
    ) {
        return 'R-1.9 — no board is being chosen'
    }
    if (nextBoardChooserId(state) !== playerId) {
        return `R-1.9 — the boards are chosen in turn order: ${nextBoardChooserId(state)} chooses next`
    }
    if (color !== undefined && !choice.free.some((board) => board.color === color)) {
        return `R-1.9 — the ${color} board is not in the box`
    }
    return undefined
}

/**
 * R-1.9 — the player takes the board, on its saved side (R-1.15 places its warbands). Once the last
 * has chosen, the Citizen boards no one took stay in the box on that side (R-8.2 reads them), and
 * setup goes on in the Law's order: R-1.19 to R-1.22 deal the piles and hands from the vault, so
 * `dealt` says the choice revealed cards.
 */
export function chooseBoard(
    state: HydratedOathGameState,
    playerId: string,
    color: Color
): { side: BoardSide; dealt: boolean } {
    const choice: BoardChoice | undefined = state.boardChoice
    const reason = reasonCannotChooseBoard(state, playerId, color)
    if (reason || !choice) throw Error(reason)
    const board = choice.free.find((free) => free.color === color)
    if (!board) throw Error(`R-1.9 — the ${color} board is not in the box`)
    // R-1.20, R-9.4 — the last choice deals from the vault, which a player's own view does not hold.
    // Saying so before anything changes lets that player's client send the choice to the server.
    if (choice.waiting.length === 1 && !state.vault) {
        throw new Visibility.UnavailableProjectedValueError(['vault'])
    }
    takeChosenBoard(state, playerId, board)
    choice.free = choice.free.filter((free) => free.color !== color)
    choice.waiting = choice.waiting.filter((id) => id !== playerId)
    if (choice.waiting.length === 0) {
        const boxed = choice.free
            .filter((free) => free.side === BoardSide.Citizen)
            .map((free) => free.color)
        if (boxed.length > 0) state.boxedCitizenColors = boxed
        delete state.boardChoice
        applySetupDeal(state, resolveSetupDeal(state.requireVault(), state.turnManager.turnOrder))
        return { side: board.side, dealt: true }
    }
    return { side: board.side, dealt: false }
}
