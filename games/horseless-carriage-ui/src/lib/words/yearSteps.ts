import { MachineState } from '@tabletop/horseless-carriage'

export type YearStep = { name: string; state?: MachineState }

/** The steps of a year in the order of play. Those without a state of their own follow by themselves. */
export const YEAR_STEPS: readonly YearStep[] = [
    { name: 'Research', state: MachineState.Researching },
    { name: 'Focus', state: MachineState.SettingFocus },
    { name: 'Building', state: MachineState.Building },
    { name: 'Offices' },
    { name: 'Sales', state: MachineState.Selling },
    { name: 'Closing' },
    { name: 'Expectations' },
    { name: 'Demand', state: MachineState.PlayingCards }
]
