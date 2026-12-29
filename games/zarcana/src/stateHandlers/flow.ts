import type { MachineContext } from '@tabletop/common'
import { drawsLeft } from '../actions/drawCards.js'
import { ScoreGame } from '../actions/scoreGame.js'
import { MachineState } from '../definition/states.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { newTurn } from '../model/turn.js'

export function turnHolder(state: HydratedZarcanaGameState): string {
    return state.turnFaction().playerId
}

export function beginTurn(state: HydratedZarcanaGameState, factionId: number): MachineState {
    const playerId = state.faction(factionId).playerId
    state.turn = newTurn()
    state.turnManager.startTurn(playerId, state.actionCount)
    state.activePlayerIds = [playerId]
    return MachineState.ChoosingOption
}

// Once the option or a power is done: the Emperor's tribute, another card drawn one at a time,
// the next power, the High Priestess's extra turn, or the next colour's turn.
export function afterOption(
    state: HydratedZarcanaGameState,
    context: MachineContext<HydratedZarcanaGameState>
): MachineState {
    const turn = state.currentTurn()
    if (state.tribute) return MachineState.PayingTribute
    if (turn.drawing) {
        if (drawsLeft(state, state.turnFaction().id) > 0) return MachineState.Drawing
        turn.drawing = undefined
    }
    if (turn.frames.length > 0) return MachineState.UsingPowers
    if (turn.extraTurns > 0) {
        turn.extraTurns -= 1
        turn.drawing = undefined
        return MachineState.ChoosingOption
    }
    return endTurn(state, context)
}

function endTurn(
    state: HydratedZarcanaGameState,
    context: MachineContext<HydratedZarcanaGameState>
): MachineState {
    const factionId = state.turnFaction().id
    const last = state.endCallerId === factionId && !state.currentTurn().callsEnd
    state.turnManager.endTurn(state.actionCount)
    if (!last) return beginTurn(state, state.nextFaction(factionId))
    state.turn = undefined
    state.activePlayerIds = []
    context.addSystemAction(ScoreGame, { revealsInfo: true })
    return MachineState.Scoring
}
