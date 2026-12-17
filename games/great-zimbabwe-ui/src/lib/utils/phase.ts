import { MachineState } from '@tabletop/great-zimbabwe'

const NAMES: Record<MachineState, string> = {
    [MachineState.FirstMonuments]: 'First monuments',
    [MachineState.Generosity]: 'The Generosity of Kings',
    [MachineState.ReligionAndCulture]: 'Religion and Culture',
    [MachineState.Revenues]: 'Revenues',
    [MachineState.Mythologies]: 'Let Us Compare Mythologies',
    [MachineState.EndOfGame]: 'The end'
}

export function phaseName(state: MachineState): string {
    return NAMES[state]
}

const SHORT_NAMES: Partial<Record<MachineState, string>> = {
    [MachineState.Generosity]: 'Generosity of Kings',
    [MachineState.Mythologies]: 'Compare Mythologies'
}

export function shortPhaseName(state: MachineState): string {
    return SHORT_NAMES[state] ?? NAMES[state]
}
