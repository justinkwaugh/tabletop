import { assert, assertExists, type GameAction, type MachineContext } from '@tabletop/common'
import { StopStockInstruction } from '../stock/stopStockInstruction.js'
import { StopRunInstruction } from '../routes/stopRunInstruction.js'
import { StopMergerAutopass, mergerAutopassDecisionOf } from '../sizedCompanies/mergerAutopass.js'
import { instructionOfTurn } from './instructionKeys.js'

/** Stops the instruction whose turn Undo took back, so its Player takes that turn (ADR 0007). */
export function stopUndoneInstruction(instructed: GameAction, context: MachineContext): void {
    const instruction = instructed.instructedBy && instructionOfTurn(instructed.instructedBy)
    assert(instruction, `Unknown instruction ${instructed.instructedBy}`)
    if (instruction.kind === 'merger') {
        assertExists(instructed.playerId, 'A merger autopass acts for its player')
        const decision = mergerAutopassDecisionOf(instructed)
        assertExists(decision, `A merger autopass made no ${instructed.type}`)
        context.addSystemAction(StopMergerAutopass, {
            playerId: instructed.playerId,
            reason: { code: 'undone', decision }
        })
        return
    }
    if (instruction.kind === 'run') {
        context.addSystemAction(StopRunInstruction, {
            companyId: instruction.companyId,
            reason: 'undone'
        })
        return
    }
    assertExists(instructed.playerId, 'A Standing Instruction acts for its player')
    context.addSystemAction(StopStockInstruction, {
        playerId: instructed.playerId,
        reason: { code: 'undone' }
    })
}
