import { assertExists, type HydratedGameState } from '@tabletop/common'

/** The Standing or Run Instruction an Instructed Action carries out. */
export type InstructionRef = { kind: 'stock' } | { kind: 'run'; companyId: string }

/** The `instructedBy` key of the turn the instruction now plays (ADR 0007). */
export function instructedTurnKey(instruction: InstructionRef, state: HydratedGameState): string {
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'An instruction plays a turn')
    const declaration =
        instruction.kind === 'stock'
            ? 'stock-instruction'
            : `run-instruction:${instruction.companyId}`
    return `${declaration}@${turn.start}`
}

export function instructionOfTurn(turnKey: string): InstructionRef | undefined {
    const match = /^(?:stock-instruction|run-instruction:(.+))@\d+$/.exec(turnKey)
    if (!match) return undefined
    return match[1] === undefined ? { kind: 'stock' } : { kind: 'run', companyId: match[1] }
}
