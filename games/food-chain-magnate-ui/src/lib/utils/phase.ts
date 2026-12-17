import { MachineState, WorkStep } from '@tabletop/food-chain-magnate'

export const PHASE_NAMES: Record<MachineState, string> = {
    [MachineState.FirstRestaurants]: 'First restaurants',
    [MachineState.ChoosingReserve]: 'Bank reserve',
    [MachineState.Restructuring]: 'Restructuring',
    [MachineState.OrderOfBusiness]: 'Order of business',
    [MachineState.Working]: 'Working 9–5',
    [MachineState.Dinnertime]: 'Dinnertime',
    [MachineState.PizzaRadios]: 'Pizza radios',
    [MachineState.Payday]: 'Payday',
    [MachineState.CleanUp]: 'Clean-up',
    [MachineState.EndOfGame]: 'Closing time'
}

export const STEP_TITLES: Record<WorkStep, string> = {
    [WorkStep.Recruit]: 'Hire',
    [WorkStep.Train]: 'Train',
    [WorkStep.Marketing]: 'Advertise',
    [WorkStep.Supplies]: 'Kitchen',
    [WorkStep.Houses]: 'Build',
    [WorkStep.Lobbying]: 'Lobby',
    [WorkStep.Restaurants]: 'Expand'
}
