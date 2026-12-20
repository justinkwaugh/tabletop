import { assertExists, type Color } from '@tabletop/common'
import { ActionType, type BoxedBoard } from '@tabletop/oath'
import { OneStepDraft } from './phaseDrafts.js'

/**
 * R-1.9 — a continued game's board choice: the boards still in the box, each on its saved side,
 * as the served view holds them; a tap picks one, Confirm sends it.
 */
export class BoardPickDraft extends OneStepDraft<Color> {
    /** The boards in the box; none unless this seat chooses now. */
    get boards(): readonly BoxedBoard[] {
        if (!this.session.liveTurnSeatId) return []
        if (!this.session.validActionTypes.includes(ActionType.ChooseBoard)) return []
        return this.session.gameState.boardChoice?.free ?? []
    }

    get picked(): BoxedBoard | undefined {
        const stored = this.stored
        return this.boards.find((board) => board.color === stored)
    }

    pick(color: Color): void {
        this.store(color)
    }

    async confirm(): Promise<void> {
        const picked = this.picked
        assertExists(picked, 'Confirm shows only once a board is picked')
        await this.session.chooseBoard(picked.color)
    }
}
