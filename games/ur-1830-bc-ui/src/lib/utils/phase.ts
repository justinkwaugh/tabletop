import { MachineState } from '@tabletop/ur-1830-bc'

// The phase of the round each machine state belongs to, as the rules name it.
export function phaseName(state: MachineState): string {
    switch (state) {
        case MachineState.DividingNations:
        case MachineState.NationAuction:
            return 'Dividing the nations'
        case MachineState.Settlement:
            return 'Settlement'
        case MachineState.PayingTribute:
        case MachineState.EriduDigging:
        case MachineState.BarahshumWindow:
        case MachineState.StateTurn:
        case MachineState.AnsweringRequest:
            return 'Development'
        case MachineState.FlowingWater:
        case MachineState.DistributingWater:
        case MachineState.CollectingHarvests:
        case MachineState.ChoosingHarvestUse:
            return 'Rainy season'
        case MachineState.EndOfGame:
            return 'The end'
    }
}
