import { MachineState, type HydratedViraGameState } from '@tabletop/vira'

export type LeadTable = Pick<HydratedViraGameState, 'machineState' | 'trick' | 'tricks'>

export function awaitsFirstLead({ machineState, trick, tricks }: LeadTable): boolean {
    return machineState === MachineState.Playing && tricks.length === 0 && trick?.plays.length === 0
}
