import { followUpSeat, MachineState, type HydratedFeudumGameState } from '@tabletop/feudum'

export interface WatchingPanel {
    readonly waitingOn?: readonly string[]
    /** R-4.4.1 */
    readonly backs?: number
}

export interface WatchingInput {
    readonly state: HydratedFeudumGameState
    readonly viewerId: string | undefined
}

export function namesInWords(names: readonly string[]): string {
    return names.length > 1
        ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
        : names.join('')
}

export function waitingWords(names: readonly string[]): string {
    return `Waiting on ${namesInWords(names)}.`
}

const OneDecides: ReadonlySet<MachineState> = new Set([
    MachineState.PlayingCards,
    MachineState.CommittingAttack,
    MachineState.PlacingDisc,
    MachineState.InspectingHarvest,
    MachineState.DiscardingWrits
])

/** R-X.1 From public facts alone, so it can't differ with what the asked seat holds. */
export function watchingPanelOf({ state, viewerId }: WatchingInput): WatchingPanel | undefined {
    const { combat, starve, writDraw } = state.flow
    const on = (playerIds: readonly string[], extra: Omit<WatchingPanel, 'waitingOn'> = {}) => {
        const others = playerIds.filter((playerId) => playerId !== viewerId)
        return others.length > 0 ? { waitingOn: others, ...extra } : undefined
    }
    switch (state.machineState) {
        case MachineState.KeepingWrits:
            return writDraw ? on([followUpSeat(state)], { backs: writDraw.drawnCount }) : undefined
        case MachineState.AwaitingDefence:
            return combat?.defenderId !== undefined ? on([combat.defenderId]) : undefined
        case MachineState.AwaitingImmunity:
            return starve ? on([starve.targetPlayerId]) : undefined
        // R-4.10-H4, R-4.12.3, R-4.10.2
        case MachineState.Nourishing:
        case MachineState.CollectingLandscapes:
        case MachineState.StoringSulfur:
            return on(state.activePlayerIds)
        default: {
            const [deciderId] = state.activePlayerIds
            return OneDecides.has(state.machineState) && deciderId !== undefined
                ? on([deciderId])
                : undefined
        }
    }
}

/** R-4.4.1 What this seat alone remembers. */
export function deckNoteOf(state: HydratedFeudumGameState, viewerId: string): string | undefined {
    const known = state.getPlayerState(viewerId).deckKnowledge?.length ?? 0
    return known > 0 ? `you know ${known} under the deck` : undefined
}
