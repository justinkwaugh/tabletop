import {
    AnsweringStationState,
    AnsweringTrainState,
    NationalizingState,
    PayingFeeState,
    PlacingHomesState,
    ReturningStationState,
    TakingLocalState,
    nationalizationDecision,
    nextConversion,
    kabinetPaused,
    pendingHome,
    stationReturn,
    type HydratedState1839
} from '@tabletop/1839'
import { controllingOwner } from '@tabletop/18xx'
import type { AwaitedDecision, DecisionNames, MoneyFormat } from '@tabletop/18xx-ui'

type Names = DecisionNames & { place(locationId: string): string; money: MoneyFormat }

/** What the table waits for in the title's own decisions. */
export function awaitedDecision1839(
    state: HydratedState1839,
    names: Names
): AwaitedDecision | undefined {
    const { playerName, companyName, place, money } = names
    switch (state.machineState) {
        case PlacingHomesState: {
            const home = pendingHome(state)
            return home
                ? {
                      title: 'Home station',
                      companyId: home.companyId,
                      text: `${companyName(home.companyId)} places its home stations`
                  }
                : undefined
        }
        case NationalizingState: {
            const decision = nationalizationDecision(state)
            return decision
                ? {
                      title: 'Nationalization',
                      companyId: decision.companyId,
                      text: `${playerName(decision.playerId)} may nationalize ${companyName(decision.companyId)}`
                  }
                : undefined
        }
        case TakingLocalState: {
            const conversion = nextConversion(state)
            return conversion
                ? {
                      title: 'New local',
                      text: `${playerName(conversion.playerId)} takes 40% of a local for ${companyName(conversion.privateId)}`
                  }
                : undefined
        }
        case AnsweringStationState: {
            const proposal = state.stationProposal
            return proposal
                ? {
                      title: proposal.kind === 'swap' ? 'Station swap' : 'Station move',
                      companyId: proposal.companyId,
                      text: `${playerName(proposal.playerId)} asks ${playerName(proposal.answeringPlayerId)} to agree to a station ${proposal.kind === 'swap' ? 'swap' : 'move'}`
                  }
                : undefined
        }
        case ReturningStationState: {
            const pending = stationReturn(state)
            return pending
                ? {
                      title: 'Station return',
                      companyId: pending.companyId,
                      text: `${companyName(pending.companyId)} returns one of its stations in ${place(pending.locationId)}`
                  }
                : undefined
        }
        case AnsweringTrainState: {
            const gift = state.trainGift
            return gift
                ? {
                      title: 'Train gift',
                      companyId: gift.companyId,
                      text: `${playerName(gift.playerId)} offers ${companyName(gift.companyId)} Diepenbrock’s train`
                  }
                : undefined
        }
        case PayingFeeState: {
            const fee = state.companyFee
            const director = fee && controllingOwner(state, fee.companyId)
            return fee
                ? {
                      title: fee.kind === 'homes' ? 'Home stations' : 'First train',
                      companyId: fee.companyId,
                      text: `${director ? playerName(director.playerId) : 'Its director'} finds ${money(fee.amount)} for ${companyName(fee.companyId)}’s ${fee.kind === 'homes' ? 'homes' : 'first train'}`
                  }
                : undefined
        }
        case 'PlacingStation': {
            const request = state.kabinetRequest
            return request && kabinetPaused(state)
                ? {
                      title: 'Kabinet-Rochussen',
                      companyId: request.companyId,
                      text: `${playerName(request.playerId)} may move one of ${companyName(request.companyId)}’s stations`
                  }
                : undefined
        }
        default:
            return undefined
    }
}
