import { ActionSource, assert, type GameAction } from '@tabletop/common'
import {
    controllingOwner,
    isRunTrains,
    nextBroughtRun,
    standingRunInstructionFor,
    type FinancialState,
    type InstructedRun,
    type InstructedRunAttachment,
    type RunInstructionState,
    type RunTrains
} from '@tabletop/18xx'

export type InstructedRunState = Pick<FinancialState, 'companies' | 'certificates'> &
    RunInstructionState
export type SimulatedCascade<State> = {
    before: State
    transitions: readonly { action: GameAction; after: State }[]
}
export type RunRefreshContext<State> = {
    simulate(action: GameAction): SimulatedCascade<State>
    read(state: State): InstructedRunState
    /** Whether the run is one the rules made for its company, with nobody deciding. */
    compelled(state: State, run: RunTrains): boolean
    /** The company whose compelled run the position waits for, if any. */
    awaited(state: State): string | undefined
    /** The companies still to operate this round whose runs the rules make. */
    ahead(state: State): readonly string[]
    key(state: State, companyId: string): string
    solve(state: State, companyId: string, key: string): Promise<InstructedRun>
}
/** `ordinal` counts the company's positions, since the runtime spends its runs in order. */
type RunPosition<State> = {
    companyId: string
    ordinal: number
    state: State
    used: InstructedRun | undefined
}

/**
 * Each round solves the earliest stale position. A run attached for a position cannot change an
 * earlier one, since each company spends its runs in order, so no position is solved twice, except
 * that a run found ahead is solved again where its routes have changed by its turn.
 */
export async function withInstructedRuns<State>(
    action: GameAction,
    context: RunRefreshContext<State>
): Promise<GameAction> {
    let cascade: SimulatedCascade<State>
    try {
        cascade = context.simulate(action)
    } catch {
        // An Action that cannot execute here fails again when applied, which reports it.
        return action
    }
    const attachments = new Map<string, InstructedRun[]>()
    const solved = new Set<string>()
    for (;;) {
        const positions = runPositions(cascade, context)
        const stale = firstStale(positions, context)
        if (!stale) return attachedTo(action, usedIn(positions, attachments))
        const { companyId, ordinal, state } = stale.position
        const position = JSON.stringify([companyId, ordinal, stale.key])
        assert(!solved.has(position), 'A run attached for a later position changed an earlier one')
        solved.add(position)
        const earlier = positions.flatMap((candidate) =>
            candidate.companyId === companyId && candidate.ordinal < ordinal && candidate.used
                ? [candidate.used]
                : []
        )
        assert(earlier.length === ordinal, 'Every earlier position used a run')
        const run = await context.solve(state, companyId, stale.key)
        attachments.set(companyId, [...earlier, run])
        if (context.awaited(state) === companyId) await solveAhead(state, attachments, context)
        cascade = context.simulate(attachedTo(action, attachments))
    }
}

/**
 * Each cascade takes as long as all its turns, so the runs it will wait for next are found
 * together. Each is checked against the position it is then made from.
 */
async function solveAhead<State>(
    state: State,
    attachments: Map<string, InstructedRun[]>,
    { ahead, key, solve }: Pick<RunRefreshContext<State>, 'ahead' | 'key' | 'solve'>
): Promise<void> {
    for (const companyId of ahead(state))
        if (!attachments.has(companyId))
            attachments.set(companyId, [await solve(state, companyId, key(state, companyId))])
}

function firstStale<State>(
    positions: readonly RunPosition<State>[],
    context: Pick<RunRefreshContext<State>, 'key'>
): { position: RunPosition<State>; key: string } | undefined {
    for (const position of positions) {
        const key = context.key(position.state, position.companyId)
        if (position.used?.key !== key) return { position, key }
    }
    return undefined
}

function usedIn<State>(
    positions: readonly RunPosition<State>[],
    attachments: ReadonlyMap<string, InstructedRun[]>
): ReadonlyMap<string, InstructedRun[]> {
    const used = new Set(positions.map((position) => position.companyId))
    return new Map([...attachments].filter(([companyId]) => used.has(companyId)))
}

function attachedTo(
    action: GameAction,
    attachments: ReadonlyMap<string, InstructedRun[]>
): GameAction {
    const copy = structuredClone(action)
    Reflect.deleteProperty(copy, 'instructedRuns')
    if (!attachments.size) return copy
    const attachedAction: GameAction & { instructedRuns: InstructedRunAttachment[] } = {
        ...copy,
        instructedRuns: [...attachments].map(([companyId, runs]) => ({ companyId, runs }))
    }
    return attachedAction
}

function runPositions<State>(
    cascade: SimulatedCascade<State>,
    { read, compelled, awaited }: Pick<RunRefreshContext<State>, 'read' | 'compelled' | 'awaited'>
): RunPosition<State>[] {
    const positions: RunPosition<State>[] = []
    const ordinals = new Map<string, number>()
    const add = (companyId: string, state: State, used: InstructedRun | undefined) => {
        const ordinal = ordinals.get(companyId) ?? 0
        ordinals.set(companyId, ordinal + 1)
        positions.push({ companyId, ordinal, state, used })
    }
    let before = cascade.before
    for (const { action, after } of cascade.transitions) {
        if (action.source === ActionSource.System && isRunTrains(action)) {
            const standing = standingRunInstructionFor(read(before), action.companyId)
            if (standing && standing.playerId === action.playerId)
                add(action.companyId, before, standing.runs[0])
            else if (compelled(before, action))
                add(action.companyId, before, nextBroughtRun(read(before), action.companyId))
        }
        before = after
    }
    const final = read(before)
    const waiting = awaited(before)
    if (waiting) add(waiting, before, nextBroughtRun(final, waiting))
    for (const declared of final.runInstructions ?? []) {
        if (declared.companyId === waiting) continue
        if (controllingOwner(final, declared.companyId)?.playerId !== declared.playerId) continue
        // More runs left than one means they were attached for a cascade that went otherwise.
        add(declared.companyId, before, declared.runs.length === 1 ? declared.runs[0] : undefined)
    }
    return positions
}
