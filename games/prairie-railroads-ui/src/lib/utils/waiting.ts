import { MachineState, type HydratedPrairieGameState } from '@tabletop/prairie-railroads'

export type Waiting = { playerId: string; doing: string }

const DOING: Partial<Record<MachineState, string>> = {
    [MachineState.Bidding]: 'is bidding',
    [MachineState.FreeBuild]: 'is laying a free first segment',
    [MachineState.ChoosingCard]: 'is choosing a card',
    [MachineState.ChoosingGrowth]: 'is choosing a city to grow',
    [MachineState.ConstructingTrack]: 'is building track',
    [MachineState.DelegatedBuild]: 'is building track for another player',
    [MachineState.OfferingStock]: 'is offering a share'
}

// The player the table waits on and the decision they are making; nothing once the game ends.
export function waitingFor(state: HydratedPrairieGameState): Waiting | undefined {
    const playerId = state.activePlayerIds[0]
    const doing = DOING[state.machineState]
    if (state.result || !playerId || !doing) {
        return undefined
    }
    return { playerId, doing }
}
