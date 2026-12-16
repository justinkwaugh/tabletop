import { assertExists, type HydratedGameState } from '@tabletop/common'

/** The Standing Instruction, Run Instruction or merger autopass an Instructed Action carries out. */
export type InstructionRef =
    { kind: 'stock' } | { kind: 'run'; companyId: string } | { kind: 'merger' }

/**
 * The `instructedBy` key of the turn the instruction now plays (ADR 0007). The merger and
 * acquisition rounds keep no turns, so each decision a merger autopass passes is a turn of its
 * own, keyed by the Action that passes it.
 */
export function instructedTurnKey(instruction: InstructionRef, state: HydratedGameState): string {
    if (instruction.kind === 'merger') return `merger-autopass@${state.actionCount}`
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'An instruction plays a turn')
    const declaration =
        instruction.kind === 'stock'
            ? 'stock-instruction'
            : `run-instruction:${instruction.companyId}`
    return `${declaration}@${turn.start}`
}

export function instructionOfTurn(turnKey: string): InstructionRef | undefined {
    const match = /^(?:(stock-instruction)|(merger-autopass)|run-instruction:(.+))@\d+$/.exec(
        turnKey
    )
    if (!match) return undefined
    if (match[1]) return { kind: 'stock' }
    if (match[2]) return { kind: 'merger' }
    return { kind: 'run', companyId: match[3] }
}
