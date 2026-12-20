import {
    getStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { Contract } from '@tabletop/coiffeur-jass'

// Playing a card takes two clicks: the first picks it, the second on the same card plays it.
export type PlaySelectionValues = { card: string }

export type PlaySelection = StagedSelectionState<PlaySelectionValues>

export const PlayStageOrder = ['card'] as const satisfies readonly (keyof PlaySelectionValues)[]

export function pickedToPlay(selection: PlaySelection): string | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'card'>(selection, 'card')
}

export function pickToPlay(cardId: string): PlaySelection {
    return setStagedSelectionValue<PlaySelectionValues, 'card'>(
        {},
        PlayStageOrder,
        'card',
        cardId,
        'manual'
    )
}

// A contract that is played more than one way (a Joker, Slalom or Gustav) is picked first, then
// declared.
export type ContractSelectionValues = { contract: Contract }

export type ContractSelection = StagedSelectionState<ContractSelectionValues>

export const ContractStageOrder = [
    'contract'
] as const satisfies readonly (keyof ContractSelectionValues)[]

export function pickedContractOf(selection: ContractSelection): Contract | undefined {
    return getStagedSelectionValue<ContractSelectionValues, 'contract'>(selection, 'contract')
}

export function pickContract(contract: Contract): ContractSelection {
    return setStagedSelectionValue<ContractSelectionValues, 'contract'>(
        {},
        ContractStageOrder,
        'contract',
        contract,
        'manual'
    )
}
