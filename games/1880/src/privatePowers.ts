import { ActionSource, assert, type HydratedAction } from '@tabletop/common'
import {
    TrainPrivatePhaseChanges,
    allPlayersPassed,
    closePrivate,
    controllingOwner,
    getCompany,
    grantPermits,
    nextOperatingCompany,
    privateOwner,
    stepAction,
    titleAction,
    trainPrivate,
    type PhaseChanges,
    type TrainMarker,
    type TrainPrivate,
    type TrainRules,
    type PrivatePowerRules,
    type StepAction
} from '@tabletop/18xx'
import * as Type from 'typebox'
import { P0Id, P0Payments, P5Id, P7Id } from './companies.js'
import { PhaseRules1880 } from './operating.js'
import { requireState1880, type HydratedState1880 } from './state.js'
import { MajorIds1880, PermitCompanies1880 } from './stock.js'
import { TrainMarker1880, TrainRules1880, payP0 } from './trainRules.js'
import { Phases1880, TrainDepot1880 } from './trains.js'

const Id = Type.String({ minLength: 1 })

export const PrivatePowerRules1880: PrivatePowerRules = {
    trackTerms: () => undefined,
    earlyTrainCompany: () => undefined
}

/** The open private's owner, when a player holds it. */
function privatePlayer(state: HydratedState1880, privateId: string): string | undefined {
    if (getCompany(state, privateId).closed) return undefined
    const owner = privateOwner(state, privateId)
    return owner?.kind === 'player' ? owner.playerId : undefined
}

/** The majors a player directs. */
export function directedMajors(state: HydratedState1880, playerId: string): string[] {
    return Rocket1880.directedMajors(state, playerId)
}

// P0, the Woosong Railway (§VI).

/**
 * The payment P0's owner may take in this share round: one brought by the last 2+2-train or the
 * last 3-train, in the share round it brings, before the next kind is bought (§VI). The last
 * 3+3-train pays its ¥100 itself.
 */
export function woosongPayment(state: HydratedState1880): number | undefined {
    if (state.machineState !== 'StockRound' || !privatePlayer(state, P0Id)) return undefined
    return P0Payments.find(
        ({ definitionId }) =>
            definitionId !== '3+3' &&
            TrainDepot1880.remaining(state.trainInventory, definitionId) === 0 &&
            Phases1880.phases.find((phase) => phase.startedBy.includes(definitionId))?.id ===
                state.phaseId
    )?.amount
}

const ClaimWoosongPaymentAction = titleAction('ClaimWoosongPayment', {
    amount: Type.Integer({ minimum: 1 })
})
export const ClaimWoosongPayment = ClaimWoosongPaymentAction.schema
export const isClaimWoosongPayment = ClaimWoosongPaymentAction.is

function canClaimWoosong(state: HydratedState1880, playerId: string): boolean {
    return (
        woosongPayment(state) !== undefined &&
        privatePlayer(state, P0Id) === playerId &&
        !state.stockRound.completed &&
        !allPlayersPassed(state) &&
        state.activePlayerIds.includes(playerId)
    )
}

/** P0's owner takes its payment in their share turn; P0 then closes (§VI). */
export class HydratedClaimWoosongPayment extends ClaimWoosongPaymentAction.Base {
    declare playerId: string
    declare amount: number
    isValid(state: HydratedState1880): boolean {
        return (
            this.source === ActionSource.User &&
            canClaimWoosong(state, this.playerId) &&
            woosongPayment(state) === this.amount
        )
    }
    apply(state: HydratedState1880): void {
        assert(this.isValid(state), 'No payment is open to claim')
        payP0(state, this.amount)
    }
}

export const ClaimWoosongStep: StepAction<HydratedState1880> = stepAction(
    ClaimWoosongPaymentAction.type,
    (action: HydratedAction): action is HydratedClaimWoosongPayment =>
        action instanceof HydratedClaimWoosongPayment,
    canClaimWoosong
)

// P5, the Jeme Tien Yow Engineer Office (§VI).

/** The company P5's owner may give its phase D permit now: their operating major without one. */
export function engineerCompany(state: HydratedState1880, playerId: string): string | undefined {
    if (privatePlayer(state, P5Id) !== playerId) return undefined
    const companyId = nextOperatingCompany(state)
    if (!companyId || !MajorIds1880.includes(companyId)) return undefined
    if (controllingOwner(state, companyId)?.playerId !== playerId) return undefined
    return (state.permits[companyId] ?? '').includes('D') ? undefined : companyId
}

const AssignEngineerAction = titleAction('AssignEngineer', { companyId: Id })
export const AssignEngineer = AssignEngineerAction.schema
export const isAssignEngineer = AssignEngineerAction.is

/** P5's owner gives one of their majors a phase D permit for good; P5 then closes (§VI). */
export class HydratedAssignEngineer extends AssignEngineerAction.Base {
    declare playerId: string
    declare companyId: string
    isValid(state: HydratedState1880): boolean {
        return (
            this.source === ActionSource.User &&
            state.activePlayerIds.includes(this.playerId) &&
            engineerCompany(state, this.playerId) === this.companyId
        )
    }
    apply(state: HydratedState1880): void {
        assert(this.isValid(state), 'The engineer office cannot be assigned here')
        grantPermits(state, this.companyId, 'D')
        closePrivate(state, P5Id)
    }
}

export const AssignEngineerStep: StepAction<HydratedState1880> = stepAction(
    AssignEngineerAction.type,
    (action: HydratedAction): action is HydratedAssignEngineer =>
        action instanceof HydratedAssignEngineer,
    (state, playerId) =>
        state.activePlayerIds.includes(playerId) && !!engineerCompany(state, playerId)
)

// P7, the Rocket of China (§VI).

/**
 * The Rocket's owner may exchange it, free, for the train on sale for one of their majors in its
 * turn, if its train limit allows; with the first 4-train it is exchanged for the second, its
 * owner choosing the company, one with room if any, else one that gives up a train; an owner with
 * no major loses the train, which leaves the game (§VI; R53).
 */
export const Rocket1880: TrainPrivate<HydratedState1880> = trainPrivate<HydratedState1880>({
    privateId: P7Id,
    forcedPhaseId: 'B3',
    depot: TrainDepot1880,
    phases: Phases1880,
    majorIds: MajorIds1880,
    get trainRules(): TrainRules {
        return TrainRules1880
    },
    get trainMarker(): TrainMarker<HydratedState1880> {
        return TrainMarker1880
    },
    phaseRules: () => PhaseRules1880,
    voluntarySteps: ['LayingTrack', 'PlacingStation', 'RunningTrains', 'BuyingTrains'],
    forcedRoom: 'prefer-room'
})

/** The company whose turn the Rocket's owner may exchange it in now, if its train limit allows. */
export function rocketCompany(state: HydratedState1880, playerId: string): string | undefined {
    return Rocket1880.exchangeCompany(state, playerId)
}

/** The majors the forced exchange may give the second 4-train to, and whether one must make room. */
export function forcedRocketCompanies(state: HydratedState1880): {
    companyIds: string[]
    makesRoom: boolean
} {
    return Rocket1880.forcedCompanies(state)
}

export const ExchangeRocketStep: StepAction<HydratedState1880> = Rocket1880.exchangeStep
export const changesPhaseAfterRocket = Rocket1880.changesPhaseAfterExchange

/**
 * The first 3-train releases every major's reserved shares; the first 4-train forces the Rocket's
 * exchange for the second (§VI, §XI, §XII).
 */
export const PhaseChanges1880: PhaseChanges = {
    schema: TrainPrivatePhaseChanges,
    apply(stateObject, event) {
        const state = requireState1880(stateObject)
        // The first 3-train puts every major's second five shares on sale, and pays the second
        // half of its capital to each with no more than five left in the bank (§XI, §XII).
        if (event.toPhaseId === 'B1') {
            PermitCompanies1880.releaseReservedShares(state)
            for (const companyId of MajorIds1880)
                PermitCompanies1880.receiveSecondCapital(state, companyId)
        }
        return Rocket1880.applyPhaseChange(state, event)
    }
}

/** The Rocket's owner chooses where the second 4-train goes; the phase change then goes on. */
export const ExchangingRocketHandler = Rocket1880.ExchangingHandler

export const PrivateActions1880 = [
    ClaimWoosongPaymentAction.define((action) => new HydratedClaimWoosongPayment(action)),
    AssignEngineerAction.define((action) => new HydratedAssignEngineer(action)),
    ...Rocket1880.actions
]

export { ExchangeRocket, isExchangeRocket } from '@tabletop/18xx'
